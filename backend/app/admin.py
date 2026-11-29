"""Administration (écrans 39 à 44) : suivi de l'activité de la plateforme pour l'équipe PlugStudy.

Règle de confidentialité : l'administration ne voit **ni le contenu ni le nom des fichiers** des étudiants, seulement la date,
le format, le nombre de pages et l'état de l'analyse. Rien ici ne lit les notions, les passages, les questions ni les
conversations : les agrégats viennent des comptes, des profils, du nombre de cours / quiz, et des documents de suivi
`uploadLogs` et `aiUsageLogs` écrits par le backend.

Le rôle administrateur se donne par l'adresse e-mail (variable `ADMIN_EMAILS`), jamais depuis l'application. Les routes
`/admin/...` répondent 401 sans connexion et 403 à un compte qui n'est pas administrateur.
"""

from __future__ import annotations

import csv
import io
import threading
import time
from collections import Counter, defaultdict
from typing import Any

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Response, status

from app.auth import get_store, verify_token
from app.config import Settings, get_settings
from app.store import Store
from app.uploadlog import ANALYSED, ERROR, PROCESSING
from app.usage import ACTIVITIES, ASSISTANT, EMBEDDINGS, EXTRACTION, SUMMARY_QUIZ

DAY = 86_400_000
SESSION_SECONDS = 12 * 3600  # une session d'administration dure 12 heures
PERIODS = (7, 30, 90)
CHART_DAYS = 14  # les graphiques « par jour » montrent toujours les 14 derniers jours
LEVELS = ["Licence 1", "Licence 2", "Licence 3", "Master 1", "Master 2"]
ERROR_LABELS = {
    "unreadable": "PDF scanné ou image",
    "format": "Format non pris en charge",
    "empty": "Aucune notion trouvée",
    "ai": "IA indisponible",
    "failed": "Autre erreur",
    "upload": "Envoi interrompu",
}

router = APIRouter(prefix="/admin", tags=["administration"])


# ---------------------------------------------------------------- accès réservé


def current_admin(authorization: str | None = Header(default=None), settings: Settings = Depends(get_settings)) -> dict[str, Any]:
    """Le compte administrateur connecté (jeton Firebase + e-mail confirmé et présent dans ADMIN_EMAILS), sinon 401 ou 403."""
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Connexion requise.")
    try:
        claims = verify_token(authorization[7:].strip(), settings)
    except Exception:  # noqa: BLE001 - jeton invalide, expiré ou service indisponible
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Connexion expirée. Reconnecte-toi.") from None
    # Session de 12 heures au plus, même si Firebase renouvelle le jeton : la connexion par code doit être refaite ensuite.
    signed_in = claims.get("auth_time")
    if isinstance(signed_in, (int, float)) and time.time() - signed_in > SESSION_SECONDS:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Session expirée. Reconnecte-toi.")
    email = str(claims.get("email") or "").strip().lower()
    if not email or claims.get("email_verified") is not True or email not in settings.admins:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Accès réservé à l'équipe.")
    return {
        "email": email,
        "name": claims.get("name") or "",
        "uid": claims.get("uid") or claims.get("sub") or "",
        "role": "super" if email in settings.super_admins else "admin",
    }


# ---------------------------------------------------------------- lecture des données


class Snapshot:
    """Ce que l'administration lit, chargé en une fois. Aucune donnée de contenu (notions, passages, conversations)."""

    def __init__(self, store: Store, now: int) -> None:
        since = now - max(PERIODS) * DAY
        self.now = now
        self.accounts = store.accounts()
        self.profiles = {doc["id"]: doc for doc in store.list(("users",))}
        self.courses = [(path[1], data) for path, data in store.list_group("courses") if len(path) == 4 and path[0] == "users"]
        self.attempts = [(path[1], data) for path, data in store.list_group("attempts") if len(path) == 4 and path[0] == "users"]
        self.sessions = [(path[1], data) for path, data in store.list_group("sessions") if len(path) == 4 and path[0] == "users"]
        self.uploads = store.query_since(("uploadLogs",), "at", since)
        self.usage = store.query_since(("aiUsageLogs",), "at", since)


_cache_lock = threading.Lock()
_cache: dict[str, Any] = {"at": 0.0, "snapshot": None}


def get_snapshot(store: Store = Depends(get_store), settings: Settings = Depends(get_settings)) -> Snapshot:
    """Instantané des données, gardé quelques secondes : l'écran fait plusieurs appels à la suite."""
    with _cache_lock:
        fresh = _cache["snapshot"] is not None and time.monotonic() - _cache["at"] < settings.admin_cache_seconds
        if not fresh:
            _cache["snapshot"] = Snapshot(store, int(time.time() * 1000))
            _cache["at"] = time.monotonic()
        return _cache["snapshot"]


# ---------------------------------------------------------------- calculs (fonctions pures, testées sans Firebase)


def initials(name: str, email: str) -> str:
    words = [word for word in (name or "").replace("-", " ").split() if word]
    if words:
        return "".join(word[0].upper() for word in words[:2])
    return (email or "?")[:1].upper()


def level_short(level: str) -> str:
    parts = (level or "").split()
    if len(parts) == 2 and parts[0] in ("Licence", "Master") and parts[1].isdigit():
        return f"{'L' if parts[0] == 'Licence' else 'M'}{parts[1]}"
    return level or "—"


def last_activity(account: dict[str, Any], uid: str, snap: Snapshot) -> int:
    """La date la plus récente parmi la dernière connexion, un quiz, une séance, un envoi ou un cours ajouté."""
    moments = [int(account.get("lastSignInAt") or 0)]
    moments += [int(d.get("at") or 0) for u, d in snap.attempts if u == uid]
    moments += [int(d.get("at") or 0) for u, d in snap.sessions if u == uid]
    moments += [int(d.get("createdAt") or 0) for u, d in snap.courses if u == uid and isinstance(d.get("createdAt"), (int, float))]
    moments += [int(d.get("at") or 0) for d in snap.uploads if d.get("uid") == uid]
    return max(moments)


def user_status(created: int, last: int, now: int) -> str:
    if created and now - created < 7 * DAY:
        return "nouveau"
    return "actif" if last and now - last < 7 * DAY else "inactif"


def top_universities(profiles: dict[str, dict[str, Any]], limit: int = 3) -> list[str]:
    counts = Counter(_university(p) for p in profiles.values() if _university(p))
    return [name for name, _ in counts.most_common(limit)]


def _university(profile: dict[str, Any]) -> str:
    return str(profile.get("universite") or "").strip().upper()


def user_rows(snap: Snapshot) -> list[dict[str, Any]]:
    courses_by, quizzes_by = Counter(u for u, _ in snap.courses), Counter(u for u, _ in snap.attempts)
    rows = []
    for account in snap.accounts:
        uid = account["uid"]
        profile = snap.profiles.get(uid, {})
        name = str(profile.get("displayName") or account.get("name") or "").strip()
        last = last_activity(account, uid, snap)
        created = int(account.get("createdAt") or 0)
        rows.append(
            {
                "uid": uid,
                "name": name or (account.get("email") or "").split("@")[0],
                "email": account.get("email") or "",
                "initials": initials(name, account.get("email") or ""),
                "university": _university(profile) or "—",
                "filiere": str(profile.get("filiere") or "").strip(),
                "niveau": str(profile.get("niveau") or "").strip(),
                "level": level_short(str(profile.get("niveau") or "")),
                "createdAt": created,
                "lastActivity": last,
                "courses": courses_by[uid],
                "quizzes": quizzes_by[uid],
                "status": user_status(created, last, snap.now),
            }
        )
    return rows


def _unit(snap: Snapshot, settings: Settings, logs: list[dict[str, Any]]) -> str:
    """« rodi » si chaque appel a un tarif connu (ou s'il n'y a encore aucun appel et que les tarifs sont réglés), sinon « tokens »."""
    if not logs:
        return "rodi" if settings.rates else "tokens"
    return "rodi" if all(log.get("rodi") is not None for log in logs) else "tokens"


def _value(log: dict[str, Any], unit: str) -> float:
    return float(log.get("rodi") or 0) if unit == "rodi" else float((log.get("tokensIn") or 0) + (log.get("tokensOut") or 0))


def _day(ms: int) -> str:
    return time.strftime("%Y-%m-%d", time.gmtime(ms / 1000))


def _series(snap: Snapshot, items: list[dict[str, Any]], value=lambda _: 1.0, days: int = CHART_DAYS) -> list[dict[str, Any]]:
    """Une valeur par jour sur les `days` derniers jours (les jours sans rien valent 0)."""
    totals: dict[str, float] = defaultdict(float)
    for item in items:
        totals[_day(int(item.get("at") or item.get("createdAt") or 0))] += value(item)
    first = snap.now - (days - 1) * DAY
    return [{"date": _day(first + i * DAY), "value": round(totals[_day(first + i * DAY)], 2)} for i in range(days)]


def _within(items: list[dict[str, Any]], snap: Snapshot, days: int) -> list[dict[str, Any]]:
    cutoff = snap.now - days * DAY
    return [item for item in items if int(item.get("at") or 0) >= cutoff]


def _days_left(balance: float | None, logs: list[dict[str, Any]], snap: Snapshot, unit: str) -> int | None:
    if balance is None or unit != "rodi":
        return None
    week = sum(_value(log, unit) for log in _within(logs, snap, 7))
    return int(balance / (week / 7)) if week > 0 else None


def _usage_summary(snap: Snapshot, settings: Settings, days: int) -> dict[str, Any]:
    logs = _within(snap.usage, snap, days)
    unit = _unit(snap, settings, logs)
    used = round(sum(_value(log, unit) for log in logs), 2)
    return {
        "unit": unit,
        "used": used,
        "xof": round(used * settings.xof_per_rodi) if unit == "rodi" else None,
        "balance": settings.rodi_balance if unit == "rodi" else None,
        "daysLeft": _days_left(settings.rodi_balance, snap.usage, snap, unit),
    }


def _upload_row(upload: dict[str, Any], people: dict[str, dict[str, Any]]) -> dict[str, Any]:
    person = people.get(upload.get("uid"), {})
    return {
        "at": int(upload.get("at") or 0),
        "initials": person.get("initials", "?"),
        "name": person.get("name", "Compte supprimé"),
        "email": person.get("email", ""),
        "university": person.get("university", "—"),
        "format": str(upload.get("format") or "").upper(),
        "pages": upload.get("pages"),
        "status": upload.get("status") or PROCESSING,
    }


def overview(snap: Snapshot, settings: Settings, days: int) -> dict[str, Any]:
    rows = user_rows(snap)
    people = {row["uid"]: row for row in rows}
    uploads = _within(snap.uploads, snap, days)
    errors = [u for u in uploads if u.get("status") == ERROR]
    active = [row for row in rows if row["lastActivity"] and snap.now - row["lastActivity"] < 7 * DAY]
    universities = top_universities(snap.profiles)
    by_university = Counter(_university(p) if _university(p) in universities else "Autres" for p in snap.profiles.values() if _university(p))
    by_level = Counter(str(p.get("niveau") or "").strip() for p in snap.profiles.values() if p.get("niveau"))
    registered = len(rows)
    return {
        "days": days,
        "registered": registered,
        "registeredWeek": sum(1 for row in rows if row["createdAt"] and snap.now - row["createdAt"] < 7 * DAY),
        "active7": len(active),
        "activePct": round(100 * len(active) / registered) if registered else 0,
        "uploads": len(uploads),
        "uploadsWeek": len(_within(snap.uploads, snap, 7)),
        "uploadsPerStudent": round(len(uploads) / registered, 1) if registered else 0,
        "errorPct": round(100 * len(errors) / len(uploads), 1) if uploads else 0,
        "errorCount": len(errors),
        "usage": _usage_summary(snap, settings, days),
        "signupsByDay": _series(snap, [{"at": row["createdAt"]} for row in rows if row["createdAt"]]),
        "uploadsByDay": _series(snap, snap.uploads),
        "byUniversity": [{"name": name, "count": by_university[name]} for name in [*universities, "Autres"] if by_university[name]],
        "byLevel": [{"name": name, "count": by_level[name]} for name in [*LEVELS, *sorted(set(by_level) - set(LEVELS))] if by_level[name]],
        "latestUploads": [_upload_row(u, people) for u in sorted(snap.uploads, key=lambda u: -int(u.get("at") or 0))[:10]],
    }


def filter_users(rows: list[dict[str, Any]], snap: Snapshot, q: str = "", universite: str = "", niveau: str = "", statut: str = "") -> list[dict[str, Any]]:
    needle = q.strip().lower()
    top = top_universities(snap.profiles)
    result = []
    for row in rows:
        if needle and needle not in f"{row['name']} {row['email']}".lower():
            continue
        if universite:
            if universite == "Autres":
                if row["university"] in top:
                    continue
            elif row["university"] != universite.upper():
                continue
        if niveau and row["niveau"] != niveau:
            continue
        if statut and row["status"] != statut:
            continue
        result.append(row)
    return sorted(result, key=lambda row: -row["lastActivity"])


def users_page(snap: Snapshot, q: str, universite: str, niveau: str, statut: str, page: int, size: int) -> dict[str, Any]:
    rows = filter_users(user_rows(snap), snap, q, universite, niveau, statut)
    start = (page - 1) * size
    return {
        "total": len(rows),
        "registered": len(snap.accounts),
        "page": page,
        "size": size,
        "universities": [*top_universities(snap.profiles), "Autres"],
        "levels": LEVELS,
        "users": rows[start : start + size],
    }


def student_detail(snap: Snapshot, settings: Settings, uid: str) -> dict[str, Any] | None:
    row = next((r for r in user_rows(snap) if r["uid"] == uid), None)
    if row is None:
        return None
    courses = [d for u, d in snap.courses if u == uid]
    attempts = [d for u, d in snap.attempts if u == uid]
    percents = [100 * d["score"] / d["total"] for d in attempts if d.get("total")]
    progress = [d.get("progress") or 0 for d in courses if d.get("status") != "error"]
    logs = [log for log in snap.usage if log.get("uid") == uid]
    month = _within(logs, snap, 30)
    unit = _unit(snap, settings, month)
    by_activity = {a: round(sum(_value(log, unit) for log in month if log.get("activity") == a), 2) for a in ACTIVITIES}
    uploads = sorted([u for u in snap.uploads if u.get("uid") == uid], key=lambda u: -int(u.get("at") or 0))
    weeks = [{"label": f"S{i + 1}", "value": 0} for i in range(8)]
    for upload in uploads:
        age = (snap.now - int(upload.get("at") or 0)) // (7 * DAY)
        if 0 <= age < 8:
            weeks[7 - age]["value"] += 1
    return {
        **row,
        "coursesErrors": sum(1 for d in courses if d.get("status") == "error"),
        "quizAveragePct": round(sum(percents) / len(percents)) if percents else None,
        "progressPct": round(sum(progress) / len(progress)) if progress else 0,
        "assistantQuestions": sum(1 for log in logs if log.get("activity") == ASSISTANT),
        "usage": {"unit": unit, "used": round(sum(_value(log, unit) for log in month), 2)},
        "coursesByWeek": weeks,
        "byActivity": [
            {"activity": "analysis", "value": round(by_activity[EXTRACTION] + by_activity[SUMMARY_QUIZ] + by_activity[EMBEDDINGS], 2)},
            {"activity": "assistant", "value": by_activity[ASSISTANT]},
        ],
        "uploads": [_upload_row(u, {uid: row}) for u in uploads[:8]],
    }


def uploads_report(snap: Snapshot, days: int, sort: str, limit: int) -> dict[str, Any]:
    rows = user_rows(snap)
    people = {row["uid"]: row for row in rows}
    uploads = _within(snap.uploads, snap, days)
    errors = [u for u in uploads if u.get("status") == ERROR]
    per_student = Counter(u.get("uid") for u in uploads)
    registered = len(rows)
    buckets = {"0 upload": 0, "1 à 2": 0, "3 à 5": 0, "6 à 10": 0, "11 et plus": 0}
    for row in rows:
        n = per_student[row["uid"]]
        key = "0 upload" if n == 0 else "1 à 2" if n <= 2 else "3 à 5" if n <= 5 else "6 à 10" if n <= 10 else "11 et plus"
        buckets[key] += 1
    states = Counter(u.get("status") or PROCESSING for u in uploads)
    ranking = []
    for uid, count in per_student.items():
        person = people.get(uid)
        if person is None:
            continue
        own = [u for u in uploads if u.get("uid") == uid]
        ranking.append(
            {
                "initials": person["initials"], "name": person["name"], "email": person["email"], "university": person["university"],
                "uploads": count, "lastUpload": max(int(u.get("at") or 0) for u in own), "errors": sum(1 for u in own if u.get("status") == ERROR),
            }
        )
    key = {"uploads": "uploads", "last": "lastUpload", "errors": "errors"}.get(sort, "uploads")
    ranking.sort(key=lambda r: (-r[key], -r["uploads"]))
    authors = len(per_student)
    return {
        "days": days,
        "uploads": len(uploads),
        "uploadsWeek": len(_within(snap.uploads, snap, 7)),
        "authors": authors,
        "authorsPct": round(100 * authors / registered) if registered else 0,
        "perAuthor": round(len(uploads) / authors, 1) if authors else 0,
        "errorPct": round(100 * len(errors) / len(uploads), 1) if uploads else 0,
        "errorCount": len(errors),
        "registered": registered,
        "byCount": [{"name": name, "count": count} for name, count in buckets.items()],
        "byFormat": [{"name": name, "count": count} for name, count in Counter(str(u.get("format") or "?").upper() for u in uploads).most_common()],
        "byState": [{"name": name, "count": states[name]} for name in (ANALYSED, ERROR, PROCESSING)],
        "errorCauses": [
            {"name": ERROR_LABELS.get(reason or "failed", "Autre erreur"), "count": count}
            for reason, count in Counter(u.get("errorReason") for u in errors).most_common()
        ],
        "ranking": ranking[:limit],
    }


def rodi_report(snap: Snapshot, settings: Settings, days: int, sort: str, limit: int) -> dict[str, Any]:
    rows = user_rows(snap)
    people = {row["uid"]: row for row in rows}
    logs = _within(snap.usage, snap, days)
    unit = _unit(snap, settings, logs)
    by_activity = {a: round(sum(_value(log, unit) for log in logs if log.get("activity") == a), 2) for a in ACTIVITIES}
    analysis = by_activity[EXTRACTION] + by_activity[SUMMARY_QUIZ] + by_activity[EMBEDDINGS]
    uploads = _within(snap.uploads, snap, days)
    messages = sum(1 for log in logs if log.get("activity") == ASSISTANT)
    students: dict[str, dict[str, float]] = defaultdict(lambda: {"analysis": 0.0, "assistant": 0.0})
    for log in logs:
        slot = "assistant" if log.get("activity") == ASSISTANT else "analysis"
        students[log.get("uid")][slot] += _value(log, unit)
    ranking = []
    for uid, parts in students.items():
        person = people.get(uid)
        if person is None:
            continue
        ranking.append(
            {
                "initials": person["initials"], "name": person["name"], "email": person["email"], "university": person["university"],
                "analysis": round(parts["analysis"], 2), "assistant": round(parts["assistant"], 2), "total": round(parts["analysis"] + parts["assistant"], 2),
            }
        )
    key = {"total": "total", "analysis": "analysis", "assistant": "assistant"}.get(sort, "total")
    ranking.sort(key=lambda r: -r[key])
    total = round(sum(by_activity.values()), 2)
    active = len([1 for row in rows if row["lastActivity"] and snap.now - row["lastActivity"] < days * DAY])
    summary = _usage_summary(snap, settings, days)
    return {
        "days": days,
        **summary,
        "perActiveStudent": round(total / active, 1) if active else 0,
        "perCourse": round(analysis / len(uploads), 1) if uploads else 0,
        "perMessage": round(by_activity[ASSISTANT] / messages, 2) if messages else 0,
        "byDay": _series(snap, snap.usage, value=lambda log: _value(log, unit)),
        "byActivity": [{"activity": activity, "value": by_activity[activity]} for activity in ACTIVITIES],
        "analysisTotal": round(analysis, 2),
        "students": ranking[:limit],
    }


# ---------------------------------------------------------------- CSV (UTF-8 avec BOM pour Excel)


def _csv(header: list[str], rows: list[list[Any]]) -> Response:
    out = io.StringIO()
    writer = csv.writer(out, delimiter=";")
    writer.writerow(header)
    writer.writerows(rows)
    return Response(content="﻿" + out.getvalue(), media_type="text/csv; charset=utf-8")


def _date(ms: int) -> str:
    return time.strftime("%Y-%m-%d %H:%M", time.gmtime(ms / 1000)) if ms else ""


# ---------------------------------------------------------------- routes


@router.get("/me")
def me(admin: dict[str, Any] = Depends(current_admin)) -> dict[str, Any]:
    return {"admin": True, "email": admin["email"], "name": admin["name"], "role": admin["role"]}


def _days(days: int) -> int:
    return days if days in PERIODS else 7


@router.get("/overview")
def get_overview(days: int = 7, _: dict = Depends(current_admin), snap: Snapshot = Depends(get_snapshot), settings: Settings = Depends(get_settings)) -> dict[str, Any]:
    return overview(snap, settings, _days(days))


@router.get("/users")
def get_users(
    q: str = "", universite: str = "", niveau: str = "", statut: str = "", page: int = Query(1, ge=1), size: int = Query(10, ge=1, le=100),
    _: dict = Depends(current_admin), snap: Snapshot = Depends(get_snapshot),
) -> dict[str, Any]:
    return users_page(snap, q, universite, niveau, statut, page, size)


@router.get("/users.csv")
def get_users_csv(q: str = "", universite: str = "", niveau: str = "", statut: str = "", _: dict = Depends(current_admin), snap: Snapshot = Depends(get_snapshot)) -> Response:
    rows = filter_users(user_rows(snap), snap, q, universite, niveau, statut)
    return _csv(
        ["Nom", "E-mail", "Université", "Filière", "Niveau", "Inscrit le", "Dernière activité", "Cours", "Quiz", "Statut"],
        [[r["name"], r["email"], r["university"], r["filiere"], r["niveau"], _date(r["createdAt"]), _date(r["lastActivity"]), r["courses"], r["quizzes"], r["status"]] for r in rows],
    )


@router.get("/users/{uid}")
def get_user(uid: str, _: dict = Depends(current_admin), snap: Snapshot = Depends(get_snapshot), settings: Settings = Depends(get_settings)) -> dict[str, Any]:
    detail = student_detail(snap, settings, uid)
    if detail is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Étudiant introuvable.")
    return detail


@router.get("/uploads")
def get_uploads(days: int = 7, sort: str = "uploads", limit: int = Query(6, ge=1, le=50), _: dict = Depends(current_admin), snap: Snapshot = Depends(get_snapshot)) -> dict[str, Any]:
    return uploads_report(snap, _days(days), sort, limit)


@router.get("/uploads.csv")
def get_uploads_csv(days: int = 7, _: dict = Depends(current_admin), snap: Snapshot = Depends(get_snapshot)) -> Response:
    report = uploads_report(snap, _days(days), "uploads", 10_000)
    return _csv(
        ["Rang", "Étudiant", "E-mail", "Université", "Uploads", "Dernier upload", "Erreurs"],
        [[i + 1, r["name"], r["email"], r["university"], r["uploads"], _date(r["lastUpload"]), r["errors"]] for i, r in enumerate(report["ranking"])],
    )


@router.get("/rodi")
def get_rodi(days: int = 30, sort: str = "total", limit: int = Query(6, ge=1, le=50), _: dict = Depends(current_admin), snap: Snapshot = Depends(get_snapshot), settings: Settings = Depends(get_settings)) -> dict[str, Any]:
    return rodi_report(snap, settings, _days(days), sort, limit)


@router.get("/rodi.csv")
def get_rodi_csv(days: int = 30, _: dict = Depends(current_admin), snap: Snapshot = Depends(get_snapshot), settings: Settings = Depends(get_settings)) -> Response:
    report = rodi_report(snap, settings, _days(days), "total", 10_000)
    unit = "RODI" if report["unit"] == "rodi" else "jetons"
    return _csv(
        ["Étudiant", "E-mail", "Université", f"Analyse des cours ({unit})", f"Assistant ({unit})", f"Total ({unit})"],
        [[r["name"], r["email"], r["university"], r["analysis"], r["assistant"], r["total"]] for r in report["students"]],
    )

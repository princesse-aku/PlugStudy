"""Rappels de révision par e-mail : un message par jour, à l'heure choisie par l'étudiant, avec ses sessions du planning.

L'envoi est déclenché de l'extérieur (un cron gratuit appelle `POST /reminders/run` chaque heure) : le plan gratuit de Render
s'endort et ne peut pas tenir sa propre horloge. Chaque appel regarde, pour chaque étudiant qui a activé les rappels, s'il est
l'heure chez lui (fuseau de son téléphone), s'il a des sessions aujourd'hui et si le rappel du jour n'est pas déjà parti.
L'adresse vient toujours du compte de connexion (jamais d'un champ que l'étudiant écrit lui-même).
"""

from __future__ import annotations

import logging
from datetime import date, datetime, timedelta, timezone
from typing import Any
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from app.config import Settings
from app.mailer import MailError, Mailer
from app.store import Store

log = logging.getLogger("plugstudy.reminders")

DEFAULT_TIMEZONE = "Africa/Porto-Novo"  # Bénin : UTC+1 (le Togo est à UTC+0, d'où le fuseau enregistré avec l'appareil)
DEFAULT_HOUR = 7


def _zone(name: Any) -> ZoneInfo:
    try:
        return ZoneInfo(str(name))
    except (ZoneInfoNotFoundError, ValueError, TypeError):
        return ZoneInfo(DEFAULT_TIMEZONE)


def _hour(value: Any) -> int:
    return value if isinstance(value, int) and not isinstance(value, bool) and 0 <= value <= 23 else DEFAULT_HOUR


def _clean(text: Any, limit: int = 80) -> str:
    return " ".join(str(text).split())[:limit]


def duration(minutes: int) -> str:
    if minutes < 60:
        return f"{minutes} min"
    hours, rest = divmod(minutes, 60)
    return f"{hours} h" if rest == 0 else f"{hours} h {rest:02d}"


def session_title(session: dict[str, Any], english: bool) -> str:
    chapter = session.get("unit") == "chapter"
    first, last = int(session.get("from", 0) or 0), int(session.get("to", 0) or 0)
    kind = session.get("kind")
    unit = ("Chapter" if english else "Chapitre") if chapter else ("Part" if english else "Partie")
    if kind == "chapter":
        if first != last:
            return f"{unit}s {first}-{last}" if english else f"{unit}s {first} à {last}"
        return f"{unit} {first}"
    if kind == "quiz":
        return f"Quiz {first}"
    if kind == "review":
        return f"{unit} {first} review" if english else f"Révision {unit.lower()} {first}"
    return "General review" if english else "Révision générale"


def _build(
    name: str,
    today_sessions: list[tuple[str, dict[str, Any]]],
    late: int,
    exams_tomorrow: list[str],
    app_url: str,
    english: bool,
) -> tuple[str, str]:
    first = _clean(name.split(" ")[0] if name.strip() else "", 40)
    lines: list[str] = []
    if english:
        subject = "Your study session today on PlugStudy"
        lines.append(f"Hi {first}," if first else "Hi,")
        lines.append("")
        if today_sessions:
            lines.append("On your study plan today:")
            lines += [f"- {course}: {session_title(s, True)} · {duration(int(s.get('minutes', 0) or 0))}" for course, s in today_sessions]
        if late:
            lines.append(f"You also have {late} late session{'s' if late > 1 else ''}.")
        lines += [f"Your {course} exam is tomorrow. Good luck!" for course in exams_tomorrow]
        lines += ["", f"Open PlugStudy: {app_url}/planning", "", "You get this message because you turned on e-mail reminders.", "To stop them: Planning > Edit > E-mail reminder."]
    else:
        subject = "Ta révision du jour sur PlugStudy"
        lines.append(f"Bonjour {first}," if first else "Bonjour,")
        lines.append("")
        if today_sessions:
            lines.append("Aujourd’hui sur ton planning :")
            lines += [f"- {course} : {session_title(s, False)} · {duration(int(s.get('minutes', 0) or 0))}" for course, s in today_sessions]
        if late:
            lines.append(f"Tu as aussi {late} session{'s' if late > 1 else ''} en retard.")
        lines += [f"Ton examen de {course} est demain. Courage !" for course in exams_tomorrow]
        lines += ["", f"Ouvre PlugStudy : {app_url}/planning", "", "Tu reçois ce message parce que tu as activé les rappels par e-mail.", "Pour les arrêter : Planning > Modifier > Rappel par e-mail."]
    return subject, "\n".join(lines)


def run_reminders(store: Store, mailer: Mailer, settings: Settings, now: float | None = None) -> dict[str, int]:
    """Envoie les rappels dus à cet instant. Renvoie des compteurs (jamais de contenu)."""
    moment = datetime.fromtimestamp(now if now is not None else datetime.now(timezone.utc).timestamp(), tz=timezone.utc)
    stats = {"checked": 0, "sent": 0, "skipped": 0, "failed": 0}
    for user in store.list(("users",)):
        if user.get("reminderEnabled") is not True:
            continue
        if stats["sent"] >= settings.reminder_max_per_run:
            break
        stats["checked"] += 1
        uid = str(user.get("id", ""))
        local = moment.astimezone(_zone(user.get("timezone")))
        hour = _hour(user.get("reminderHour"))
        today = local.date()
        if not hour <= local.hour < hour + settings.reminder_grace_hours or user.get("reminderSentOn") == today.isoformat():
            stats["skipped"] += 1
            continue
        today_iso, tomorrow_iso = today.isoformat(), (today + timedelta(days=1)).isoformat()
        today_sessions: list[tuple[str, dict[str, Any]]] = []
        late = 0
        exams_tomorrow: list[str] = []
        for plan in store.list(("users", uid, "plans")):
            course = _clean(plan.get("courseName", "")) or "PlugStudy"
            exam = str(plan.get("examDate", ""))
            if exam == tomorrow_iso:
                exams_tomorrow.append(course)
            for session in plan.get("sessions", []) or []:
                if not isinstance(session, dict) or session.get("done"):
                    continue
                day = str(session.get("date", ""))
                if day == today_iso:
                    today_sessions.append((course, session))
                elif day < today_iso and exam >= today_iso:
                    late += 1
        if not today_sessions and not exams_tomorrow:
            stats["skipped"] += 1
            continue
        email = store.email_of(uid)
        if not email:
            stats["skipped"] += 1
            continue
        subject, text = _build(str(user.get("displayName") or ""), today_sessions, late, exams_tomorrow, settings.app_url.rstrip("/"), user.get("langue") == "en")
        try:
            mailer.send(email, subject, text)
        except MailError:
            stats["failed"] += 1
            continue
        store.set(("users", uid), {"reminderSentOn": today.isoformat()}, merge=True)
        stats["sent"] += 1
    log.info("rappels : %s", stats)
    return stats

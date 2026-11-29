import json
import time

import pytest
from fastapi.testclient import TestClient

import app.admin as admin_module
from app.admin import DAY, Snapshot, level_short, initials, overview, rodi_report, uploads_report, user_rows
from app.auth import get_store
from app.config import Settings, get_settings
from app.main import app
from app.store import MemoryStore, course_path
from app.usage import MeteredAI, activity_of, rodi_of
from tests.conftest import COURSE_ID, COURSE_TEXT, UID, FakeAI

NOW = int(time.time() * 1000)
ADMIN = "equipe@plugstudy.test"


def ago(days: float) -> int:
    return int(NOW - days * DAY)


@pytest.fixture
def settings() -> Settings:
    return Settings(
        firebase_project_id="demo", admin_emails=f"{ADMIN}, autre@plugstudy.test", admin_cache_seconds=0,
        rodi_rates=json.dumps({"modele-test": [1000, 2000]}), rodi_balance=100000, _env_file=None,
    )


@pytest.fixture
def store() -> MemoryStore:
    """Trois étudiants : Aïcha (UAC, active), Kossi (UL, inactif), Senami (UAC, nouvelle). Un cours porte un nom secret."""
    m = MemoryStore()
    m.accounts_data = [
        {"uid": "u1", "email": "aicha@exemple.com", "name": "Aïcha Bello", "createdAt": ago(40), "lastSignInAt": ago(0.2)},
        {"uid": "u2", "email": "kossi@exemple.com", "name": "Kossi Mensah", "createdAt": ago(60), "lastSignInAt": ago(20)},
        {"uid": "u3", "email": "senami@exemple.com", "name": "Senami Hounkpatin", "createdAt": ago(2), "lastSignInAt": ago(1)},
    ]
    m.set(("users", "u1"), {"niveau": "Licence 2", "filiere": "Droit", "universite": "uac", "displayName": "Aïcha Bello"})
    m.set(("users", "u2"), {"niveau": "Licence 3", "filiere": "Économie", "universite": "UL"})
    m.set(("users", "u3"), {"niveau": "Master 1", "filiere": "Gestion", "universite": "UAC"})
    m.set(course_path("u1", "c1"), {"name": "SECRET Droit pénal", "fileName": "cours_secret.pdf", "status": "ready", "progress": 80, "createdAt": ago(3)})
    m.set(course_path("u1", "c2"), {"name": "SECRET Contrats", "fileName": "contrats_secret.docx", "status": "error", "progress": 0, "createdAt": ago(1)})
    m.set(course_path("u1", "c1", "notions", "n1"), {"title": "SECRET notion", "excerpt": "SECRET extrait"})
    m.set(("users", "u1", "attempts", "t1"), {"at": ago(1), "score": 3, "total": 4})
    m.set(("users", "u1", "attempts", "t2"), {"at": ago(2), "score": 4, "total": 4})
    m.set(("users", "u2", "attempts", "t3"), {"at": ago(25), "score": 1, "total": 4})
    for i, (uid, fmt, pages, state, reason, days) in enumerate(
        [
            ("u1", "pdf", 36, "analysed", None, 3), ("u1", "docx", 22, "error", "unreadable", 1), ("u1", "pdf", 10, "analysed", None, 20),
            ("u2", "pdf", 61, "error", "format", 26), ("u3", "pptx", 18, "processing", None, 0.1),
        ]
    ):
        m.set(("uploadLogs", f"{uid}_c{i}"), {"uid": uid, "courseId": f"c{i}", "at": ago(days), "format": fmt, "pages": pages, "status": state, "errorReason": reason})
    for uid, activity, days, rodi in [
        ("u1", "extraction", 3, 10.0), ("u1", "summary_quiz", 3, 4.0), ("u1", "assistant", 1, 1.5), ("u2", "extraction", 26, 8.0), ("u2", "assistant", 5, 2.0),
    ]:
        m.add(("aiUsageLogs",), {"uid": uid, "at": ago(days), "activity": activity, "model": "modele-test", "tokensIn": 1000, "tokensOut": 500, "rodi": rodi})
    return m


@pytest.fixture
def snap(store) -> Snapshot:
    return Snapshot(store, NOW)


@pytest.fixture
def client(store, settings, monkeypatch):
    monkeypatch.setattr(admin_module, "verify_token", lambda token, _s: {"email": ADMIN, "email_verified": True, "uid": "admin1", "name": "Amen"} if token == "ok" else (_ for _ in ()).throw(ValueError("jeton")))
    app.dependency_overrides[get_store] = lambda: store
    app.dependency_overrides[get_settings] = lambda: settings
    yield TestClient(app)
    app.dependency_overrides.clear()


AUTH = {"Authorization": "Bearer ok"}


class TestAccesReserve:
    def test_sans_connexion_c_est_401(self, client):
        for path in ("/admin/me", "/admin/overview", "/admin/users", "/admin/uploads", "/admin/rodi", "/admin/users.csv"):
            assert client.get(path).status_code == 401, path

    def test_jeton_invalide_c_est_401(self, client):
        assert client.get("/admin/me", headers={"Authorization": "Bearer faux"}).status_code == 401

    def test_un_etudiant_ordinaire_c_est_403(self, client, monkeypatch):
        monkeypatch.setattr(admin_module, "verify_token", lambda *_: {"email": "etudiant@exemple.com", "email_verified": True, "uid": "u1"})
        assert client.get("/admin/overview", headers=AUTH).status_code == 403

    def test_une_adresse_non_confirmee_c_est_403(self, client, monkeypatch):
        monkeypatch.setattr(admin_module, "verify_token", lambda *_: {"email": ADMIN, "email_verified": False, "uid": "x"})
        assert client.get("/admin/me", headers=AUTH).status_code == 403

    def test_sans_aucun_administrateur_configure_tout_est_ferme(self, client, settings, monkeypatch):
        app.dependency_overrides[get_settings] = lambda: Settings(admin_emails="", admin_cache_seconds=0, _env_file=None)
        assert client.get("/admin/me", headers=AUTH).status_code == 403

    def test_l_administrateur_passe_meme_avec_une_autre_casse(self, client, monkeypatch):
        monkeypatch.setattr(admin_module, "verify_token", lambda *_: {"email": ADMIN.upper(), "email_verified": True, "uid": "x"})
        reply = client.get("/admin/me", headers=AUTH)
        assert reply.status_code == 200 and reply.json()["admin"] is True


class TestCalculs:
    def test_initiales_et_niveaux(self):
        assert initials("Honorat Dossou", "h@x.com") == "HD"
        assert initials("", "kossi@x.com") == "K"
        assert level_short("Licence 1") == "L1" and level_short("Master 2") == "M2" and level_short("") == "—"

    def test_statuts_des_etudiants(self, snap):
        rows = {r["uid"]: r for r in user_rows(snap)}
        assert rows["u1"]["status"] == "actif"
        assert rows["u2"]["status"] == "inactif"
        assert rows["u3"]["status"] == "nouveau"
        assert rows["u1"]["courses"] == 2 and rows["u1"]["quizzes"] == 2
        assert rows["u1"]["university"] == "UAC"  # normalisée en majuscules

    def test_vue_d_ensemble(self, snap, settings):
        data = overview(snap, settings, 30)
        assert data["registered"] == 3 and data["registeredWeek"] == 1
        assert data["active7"] == 2 and data["activePct"] == 67
        assert data["uploads"] == 5 and data["errorCount"] == 2 and data["errorPct"] == 40.0
        assert data["usage"]["unit"] == "rodi" and data["usage"]["used"] == 25.5
        assert data["usage"]["balance"] == 100000 and data["usage"]["daysLeft"] is not None
        assert len(data["signupsByDay"]) == 14 and len(data["uploadsByDay"]) == 14
        assert {u["name"] for u in data["byUniversity"]} == {"UAC", "UL", "Autres"} - {"Autres"} | set()
        assert data["latestUploads"][0]["status"] == "processing"  # le plus récent d'abord

    def test_la_periode_change_les_chiffres(self, snap, settings):
        assert overview(snap, settings, 7)["uploads"] == 3  # envois de moins de 7 jours
        assert overview(snap, settings, 90)["uploads"] == 5

    def test_rapport_des_uploads(self, snap):
        data = uploads_report(snap, 30, "uploads", 6)
        assert data["uploads"] == 5 and data["authors"] == 3
        assert {c["name"]: c["count"] for c in data["byFormat"]} == {"PDF": 3, "DOCX": 1, "PPTX": 1}
        assert {c["name"]: c["count"] for c in data["byState"]} == {"analysed": 2, "error": 2, "processing": 1}
        assert {c["name"] for c in data["errorCauses"]} == {"PDF scanné ou image", "Format non pris en charge"}
        assert data["ranking"][0]["name"] == "Aïcha Bello" and data["ranking"][0]["uploads"] == 3 and data["ranking"][0]["errors"] == 1
        assert sum(c["count"] for c in data["byCount"]) == 3

    def test_rapport_rodi(self, snap, settings):
        data = rodi_report(snap, settings, 30, "total", 6)
        assert data["unit"] == "rodi" and data["used"] == 25.5
        activities = {a["activity"]: a["value"] for a in data["byActivity"]}
        assert activities == {"extraction": 18.0, "summary_quiz": 4.0, "embeddings": 0.0, "assistant": 3.5}
        assert data["students"][0]["name"] == "Aïcha Bello" and data["students"][0]["total"] == 15.5
        assert data["perMessage"] == 1.75

    def test_sans_tarif_connu_on_compte_les_jetons(self, snap):
        for log in snap.usage:
            log["rodi"] = None  # appels faits quand aucun tarif n'était réglé
        data = rodi_report(snap, Settings(admin_cache_seconds=0, _env_file=None), 30, "total", 6)
        assert data["unit"] == "tokens"
        assert data["used"] == 5 * 1500 and data["balance"] is None and data["xof"] is None

    def test_tarif_rodi_par_million_de_jetons(self, settings):
        assert rodi_of(settings, "modele-test", 1_000_000, 500_000) == 2000.0
        assert rodi_of(settings, "inconnu", 10, 10) is None
        assert Settings(rodi_rates="pas du json", _env_file=None).rates == {}


class TestRoutes:
    def test_utilisateurs_filtres_et_pagines(self, client):
        data = client.get("/admin/users", params={"size": 2}, headers=AUTH).json()
        assert data["total"] == 3 and len(data["users"]) == 2 and data["users"][0]["name"] == "Senami Hounkpatin"  # la plus récente activité d'abord
        assert [u["name"] for u in client.get("/admin/users", params={"q": "kossi"}, headers=AUTH).json()["users"]] == ["Kossi Mensah"]
        assert client.get("/admin/users", params={"universite": "UAC"}, headers=AUTH).json()["total"] == 2
        assert client.get("/admin/users", params={"niveau": "Master 1"}, headers=AUTH).json()["total"] == 1
        assert client.get("/admin/users", params={"statut": "inactif"}, headers=AUTH).json()["total"] == 1

    def test_detail_d_un_etudiant(self, client):
        data = client.get("/admin/users/u1", headers=AUTH).json()
        assert data["courses"] == 2 and data["coursesErrors"] == 1
        assert data["quizzes"] == 2 and data["quizAveragePct"] == 88
        assert data["progressPct"] == 80
        assert data["assistantQuestions"] == 1
        assert data["usage"]["used"] == 15.5
        assert [a["activity"] for a in data["byActivity"]] == ["analysis", "assistant"]
        assert len(data["coursesByWeek"]) == 8 and len(data["uploads"]) == 3
        assert client.get("/admin/users/inconnu", headers=AUTH).status_code == 404

    def test_exports_csv(self, client):
        reply = client.get("/admin/users.csv", headers=AUTH)
        assert reply.status_code == 200 and reply.headers["content-type"].startswith("text/csv")
        lines = reply.text.lstrip("﻿").splitlines()
        assert lines[0].startswith("Nom;E-mail;Université") and len(lines) == 4
        assert "kossi@exemple.com" in reply.text
        assert client.get("/admin/uploads.csv", headers=AUTH).status_code == 200
        assert client.get("/admin/rodi.csv", headers=AUTH).status_code == 200

    def test_periode_inconnue_retombe_sur_7_jours(self, client):
        assert client.get("/admin/overview", params={"days": 999}, headers=AUTH).json()["days"] == 7


class TestConfidentialite:
    """L'administration ne voit jamais le contenu ni le nom des fichiers, ni les noms de cours."""

    def test_aucune_reponse_ne_contient_de_contenu_de_cours(self, client):
        paths = ["/admin/overview", "/admin/users", "/admin/users/u1", "/admin/uploads", "/admin/rodi", "/admin/users.csv", "/admin/uploads.csv", "/admin/rodi.csv"]
        for path in paths:
            body = client.get(path, headers=AUTH).text
            assert "SECRET" not in body, path
            assert "cours_secret" not in body and "contrats_secret" not in body, path
            assert "fileName" not in body, path


class StubAI:
    """Une IA factice qui dit ce qu'elle a consommé, comme le vrai client."""

    def __init__(self, usage=("modele-test", 1000, 500), fail=False):
        self.usage, self.fail = usage, fail

    def last_usage(self):
        return self.usage

    def complete_json(self, **_):
        if self.fail:
            raise RuntimeError("panne")
        return {"ok": True}

    def embed(self, texts):
        return [[0.0]]


class TestSuiviDeLaConsommation:
    def test_activite_d_apres_la_consigne(self):
        assert activity_of("Tu extrais les notions") == "extraction"
        assert activity_of("Tu es l'assistant d'un étudiant") == "assistant"
        for system in ("Tu résumes un cours", "Tu écris des questions", "Tu corriges la réponse", "Tu reformules des questions"):
            assert activity_of(system) == "summary_quiz"

    def test_chaque_appel_est_consigne_sans_son_contenu(self, settings):
        store = MemoryStore()
        ai = MeteredAI(StubAI(), store, settings, "u1")
        ai.complete_json(role="fast", system="Tu es l'assistant", user="Mon texte privé", max_tokens=10)
        ai.embed(["autre texte privé"])
        logs = [doc for path, doc in store.docs.items() if path[0] == "aiUsageLogs"]
        assert sorted(log["activity"] for log in logs) == ["assistant", "embeddings"]
        assert all(log["uid"] == "u1" and log["tokensIn"] == 1000 and log["tokensOut"] == 500 for log in logs)
        assert {log["rodi"] for log in logs} == {2.0}
        assert "privé" not in json.dumps(logs)

    def test_un_appel_en_echec_est_consigne_aussi(self, settings):
        store = MemoryStore()
        with pytest.raises(RuntimeError):
            MeteredAI(StubAI(fail=True), store, settings, "u1").complete_json(role="fast", system="Tu résumes", user="x")
        assert len([1 for path in store.docs if path[0] == "aiUsageLogs"]) == 1

    def test_le_suivi_ne_fait_jamais_echouer_l_etudiant(self, settings):
        class Broken(MemoryStore):
            def add(self, *_):
                raise RuntimeError("Firestore indisponible")

        assert MeteredAI(StubAI(), Broken(), settings, "u1").complete_json(role="fast", system="Tu résumes", user="x") == {"ok": True}

    def test_sans_information_de_consommation_rien_n_est_ecrit(self, settings):
        store = MemoryStore()
        MeteredAI(FakeAI(), store, settings, "u1").complete_json(role="fast", system="Tu résumes un cours", user="x")
        assert not [path for path in store.docs if path[0] == "aiUsageLogs"]


class TestSuiviDesEnvois:
    def test_un_cours_analyse_laisse_une_trace_sans_nom_de_fichier(self, store_with_course, settings):
        from app.pipeline import process_course

        store = store_with_course
        process_course(store, FakeAI(), settings, UID, COURSE_ID, "cours_prive.txt", COURSE_TEXT.encode())
        log = store.get(("uploadLogs", f"{UID}_{COURSE_ID}"))
        assert log["status"] == "analysed" and log["format"] == "txt" and log["pages"] >= 1 and log["size"] > 0
        assert "cours_prive" not in json.dumps(log) and "Algorithmique" not in json.dumps(log)

    def test_un_fichier_illisible_est_note_en_erreur_avec_sa_cause(self, store_with_course, settings):
        from app.pipeline import process_course

        store = store_with_course
        process_course(store, FakeAI(), settings, UID, COURSE_ID, "scan.txt", b"x")
        log = store.get(("uploadLogs", f"{UID}_{COURSE_ID}"))
        assert log["status"] == "error" and log["errorReason"] == "unreadable"

    def test_la_reprise_apres_redemarrage_met_aussi_le_suivi_a_jour(self, store_with_course):
        from app.recovery import recover_stalled_courses

        store = store_with_course
        recover_stalled_courses(store, time.time() + 10)
        assert store.get(("uploadLogs", f"{UID}_{COURSE_ID}"))["status"] == "error"


@pytest.fixture
def store_with_course() -> MemoryStore:
    m = MemoryStore()
    m.set(course_path(UID, COURSE_ID), {"name": "Algorithmique", "status": "preparing", "progress": 0})
    return m


class TestSessionDe12Heures:
    def test_une_session_de_plus_de_12_heures_est_refusee(self, client, monkeypatch):
        recent = time.time() - 3600
        monkeypatch.setattr(admin_module, "verify_token", lambda *_: {"email": ADMIN, "email_verified": True, "uid": "x", "auth_time": recent})
        assert client.get("/admin/me", headers=AUTH).status_code == 200
        old = time.time() - 13 * 3600
        monkeypatch.setattr(admin_module, "verify_token", lambda *_: {"email": ADMIN, "email_verified": True, "uid": "x", "auth_time": old})
        reply = client.get("/admin/me", headers=AUTH)
        assert reply.status_code == 401 and "Session expirée" in reply.json()["detail"]

    def test_le_role_est_relu_a_chaque_requete(self, client, monkeypatch, settings):
        """Retirer une adresse de la liste coupe l'accès tout de suite, sans attendre la fin de la session."""
        monkeypatch.setattr(admin_module, "verify_token", lambda *_: {"email": ADMIN, "email_verified": True, "uid": "x", "auth_time": time.time()})
        assert client.get("/admin/me", headers=AUTH).status_code == 200
        app.dependency_overrides[get_settings] = lambda: Settings(admin_emails="autre@plugstudy.test", admin_cache_seconds=0, _env_file=None)
        assert client.get("/admin/me", headers=AUTH).status_code == 403

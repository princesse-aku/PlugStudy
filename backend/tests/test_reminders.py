from __future__ import annotations

from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient

from app.auth import get_store
from app.config import Settings, get_settings
from app.mailer import MailError, get_mailer
from app.main import app
from app.reminders import run_reminders
from app.store import MemoryStore

UID = "u1"
TODAY = "2026-12-07"
# 06 h 30 UTC = 07 h 30 au Bénin (UTC+1)
AT_0730 = datetime(2026, 12, 7, 6, 30, tzinfo=timezone.utc).timestamp()


class FakeMailer:
    def __init__(self, fail: bool = False) -> None:
        self.sent: list[tuple[str, str, str]] = []
        self.fail = fail

    def send(self, to: str, subject: str, text: str) -> None:
        if self.fail:
            raise MailError("refus")
        self.sent.append((to, subject, text))


def session(date: str = TODAY, kind: str = "chapter", frm: int = 2, minutes: int = 60, done: bool = False) -> dict:
    return {"date": date, "kind": kind, "unit": "chapter", "from": frm, "to": frm, "minutes": minutes, "done": done}


@pytest.fixture
def settings() -> Settings:
    return Settings(_env_file=None, cron_secret="secret", mail_from_email="no-reply@plugstudy.test", brevo_api_key="x", app_url="https://app.test")


@pytest.fixture
def store() -> MemoryStore:
    s = MemoryStore()
    s.accounts_data.append({"uid": UID, "email": "etudiant@exemple.com", "name": "Awa", "createdAt": 0, "lastSignInAt": 0})
    s.set(("users", UID), {"displayName": "Awa Dossou", "langue": "fr", "reminderEnabled": True, "reminderHour": 7, "timezone": "Africa/Porto-Novo"})
    s.set(("users", UID, "plans", "c1"), {"courseName": "Algorithmique", "examDate": "2026-12-20", "sessions": [session(), session("2026-12-08", "quiz", 1)]})
    return s


class TestRappels:
    def test_envoie_les_sessions_du_jour_a_l_heure_choisie(self, store, settings):
        mailer = FakeMailer()
        stats = run_reminders(store, mailer, settings, AT_0730)
        assert stats["sent"] == 1
        to, subject, text = mailer.sent[0]
        assert to == "etudiant@exemple.com" and subject == "Ta révision du jour sur PlugStudy"
        assert "Bonjour Awa," in text and "Algorithmique : Chapitre 2 · 1 h" in text
        assert "Quiz 1" not in text  # la session de demain n'y est pas
        assert "https://app.test/planning" in text
        assert store.get(("users", UID))["reminderSentOn"] == TODAY

    def test_un_seul_rappel_par_jour(self, store, settings):
        mailer = FakeMailer()
        run_reminders(store, mailer, settings, AT_0730)
        assert run_reminders(store, mailer, settings, AT_0730 + 3600)["sent"] == 0
        assert len(mailer.sent) == 1

    def test_pas_avant_l_heure_ni_apres_le_delai_de_grace(self, store, settings):
        mailer = FakeMailer()
        before = datetime(2026, 12, 7, 5, 30, tzinfo=timezone.utc).timestamp()  # 06 h 30 chez lui
        after = datetime(2026, 12, 7, 9, 30, tzinfo=timezone.utc).timestamp()  # 10 h 30 chez lui : 3 h de grâce dépassées
        assert run_reminders(store, mailer, settings, before)["sent"] == 0
        assert run_reminders(store, mailer, settings, after)["sent"] == 0
        # Un cron en retard de deux heures envoie encore le rappel.
        late = datetime(2026, 12, 7, 8, 30, tzinfo=timezone.utc).timestamp()  # 09 h 30 chez lui
        assert run_reminders(store, mailer, settings, late)["sent"] == 1

    def test_utilise_le_fuseau_de_l_appareil(self, store, settings):
        store.set(("users", UID), {"timezone": "Africa/Lome"}, merge=True)  # UTC+0 : 06 h 30 chez lui
        assert run_reminders(store, FakeMailer(), settings, AT_0730)["sent"] == 0
        assert run_reminders(store, FakeMailer(), settings, AT_0730 + 3600)["sent"] == 1
        store.set(("users", UID), {"timezone": "Pas/Un-fuseau", "reminderSentOn": None}, merge=True)  # inconnu : fuseau du Bénin
        assert run_reminders(store, FakeMailer(), settings, AT_0730)["sent"] == 1

    def test_pas_de_rappel_si_desactive_ou_rien_a_faire(self, store, settings):
        mailer = FakeMailer()
        store.set(("users", UID), {"reminderEnabled": False}, merge=True)
        assert run_reminders(store, mailer, settings, AT_0730)["checked"] == 0
        store.set(("users", UID), {"reminderEnabled": True}, merge=True)
        store.set(("users", UID, "plans", "c1"), {"courseName": "Algorithmique", "examDate": "2026-12-20", "sessions": [session(done=True), session("2026-12-09")]})
        assert run_reminders(store, mailer, settings, AT_0730)["sent"] == 0
        assert mailer.sent == []

    def test_signale_les_sessions_en_retard_et_l_examen_du_lendemain(self, store, settings):
        store.set(
            ("users", UID, "plans", "c1"),
            {"courseName": "Algorithmique", "examDate": "2026-12-08", "sessions": [session(), session("2026-12-05", "quiz", 1)]},
        )
        mailer = FakeMailer()
        run_reminders(store, mailer, settings, AT_0730)
        text = mailer.sent[0][2]
        assert "1 session en retard" in text and "Ton examen de Algorithmique est demain" in text

    def test_examen_demain_meme_sans_session_aujourd_hui(self, store, settings):
        store.set(("users", UID, "plans", "c1"), {"courseName": "Droit", "examDate": "2026-12-08", "sessions": []})
        mailer = FakeMailer()
        assert run_reminders(store, mailer, settings, AT_0730)["sent"] == 1
        assert "Ton examen de Droit est demain" in mailer.sent[0][2]

    def test_en_anglais(self, store, settings):
        store.set(("users", UID), {"langue": "en"}, merge=True)
        mailer = FakeMailer()
        run_reminders(store, mailer, settings, AT_0730)
        assert mailer.sent[0][1] == "Your study session today on PlugStudy" and "Chapter 2 · 1 h" in mailer.sent[0][2]

    def test_l_adresse_vient_du_compte_pas_du_profil(self, store, settings):
        store.set(("users", UID), {"email": "pirate@exemple.com"}, merge=True)
        mailer = FakeMailer()
        run_reminders(store, mailer, settings, AT_0730)
        assert mailer.sent[0][0] == "etudiant@exemple.com"

    def test_pas_d_envoi_sans_adresse_confirmee(self, store, settings):
        store.accounts_data[0]["emailVerified"] = False
        assert run_reminders(store, FakeMailer(), settings, AT_0730)["sent"] == 0

    def test_echec_d_envoi_compte_et_ne_marque_pas_le_jour(self, store, settings):
        stats = run_reminders(store, FakeMailer(fail=True), settings, AT_0730)
        assert stats["failed"] == 1 and stats["sent"] == 0
        assert store.get(("users", UID)).get("reminderSentOn") is None  # le prochain passage réessaie

    def test_plafond_par_passage(self, store, settings):
        for n in range(3):
            uid = f"v{n}"
            store.accounts_data.append({"uid": uid, "email": f"{uid}@exemple.com"})
            store.set(("users", uid), {"reminderEnabled": True, "reminderHour": 7, "timezone": "Africa/Porto-Novo"})
            store.set(("users", uid, "plans", "c1"), {"courseName": "X", "examDate": "2026-12-20", "sessions": [session()]})
        small = settings.model_copy(update={"reminder_max_per_run": 2})
        assert run_reminders(store, FakeMailer(), small, AT_0730)["sent"] == 2


class TestRouteCron:
    @pytest.fixture
    def client(self, store, settings):
        mailer = FakeMailer()
        app.dependency_overrides[get_store] = lambda: store
        app.dependency_overrides[get_settings] = lambda: settings
        app.dependency_overrides[get_mailer] = lambda: mailer
        yield TestClient(app)
        app.dependency_overrides.clear()

    def test_refuse_sans_secret_ou_avec_un_mauvais_secret(self, client):
        assert client.post("/reminders/run").status_code == 401
        assert client.post("/reminders/run", headers={"X-Cron-Secret": "faux"}).status_code == 401

    def test_accepte_le_bon_secret(self, client):
        response = client.post("/reminders/run", headers={"X-Cron-Secret": "secret"})
        assert response.status_code == 200 and set(response.json()) == {"checked", "sent", "skipped", "failed"}

    def test_la_route_n_existe_pas_sans_secret_configure(self, store):
        off = Settings(_env_file=None, cron_secret="", mail_from_email="a@b.c", brevo_api_key="x")
        app.dependency_overrides[get_store] = lambda: store
        app.dependency_overrides[get_settings] = lambda: off
        try:
            assert TestClient(app).post("/reminders/run", headers={"X-Cron-Secret": ""}).status_code == 404
        finally:
            app.dependency_overrides.clear()

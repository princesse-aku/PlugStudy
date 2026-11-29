import json
import re
import time

import pytest
from fastapi.testclient import TestClient

import app.admin as admin_module
import app.admin_auth as auth_module
from app.admin_auth import COLLECTION, MAX_ATTEMPTS, _Window, _key
from app.auth import get_store
from app.config import Settings, get_settings
from app.mailer import MailError, get_mailer
from app.main import app
from app.store import MemoryStore

ADMIN = "equipe@plugstudy.test"
SUPER = "chef@plugstudy.test"


class FakeMailer:
    def __init__(self, fail: bool = False):
        self.sent: list[tuple[str, str, str]] = []
        self.fail = fail

    def send(self, to, subject, text):
        if self.fail:
            raise MailError("panne")
        self.sent.append((to, subject, text))

    def last_code(self) -> str:
        return re.search(r"\b(\d{6})\b", self.sent[-1][2]).group(1)


@pytest.fixture
def mailer():
    return FakeMailer()


@pytest.fixture
def store():
    return MemoryStore()


@pytest.fixture
def client(store, mailer, monkeypatch):
    monkeypatch.setattr(auth_module, "_by_email", _Window())
    monkeypatch.setattr(auth_module, "_by_ip", _Window())
    settings = Settings(admin_emails=ADMIN, super_admin_emails=SUPER, admin_cache_seconds=0, resend_api_key="cle-de-test", mail_from_email="codes@plugstudy.test", _env_file=None)
    app.dependency_overrides[get_store] = lambda: store
    app.dependency_overrides[get_mailer] = lambda: mailer
    app.dependency_overrides[get_settings] = lambda: settings
    yield TestClient(app)
    app.dependency_overrides.clear()


def ask(client, email=ADMIN):
    return client.post("/admin/auth/code", json={"email": email})


def verify(client, code, email=ADMIN):
    return client.post("/admin/auth/verify", json={"email": email, "code": code})


class TestDemandeDuCode:
    def test_un_administrateur_recoit_un_code_a_6_chiffres(self, client, mailer, store):
        reply = ask(client)
        assert reply.status_code == 202 and reply.json() == {"sent": True}
        to, subject, text = mailer.sent[0]
        assert to == ADMIN and "PlugStudy" in subject and "10 minutes" in text
        assert re.fullmatch(r"\d{6}", mailer.last_code())

    def test_le_code_n_est_jamais_garde_en_clair(self, client, mailer, store):
        ask(client)
        stored = json.dumps([doc for doc in store.docs.values()], default=str)
        assert mailer.last_code() not in stored.replace(store.get(_key(ADMIN))["hash"], "")  # seul un hachage salé est écrit
        record = store.get(_key(ADMIN))
        assert set(record) == {"hash", "salt", "expiresAt", "attempts"}

    def test_une_adresse_inconnue_recoit_la_meme_reponse_sans_rien_envoyer(self, client, mailer, store):
        reply = ask(client, "etudiant@exemple.com")
        assert reply.status_code == 202 and reply.json() == {"sent": True}
        assert mailer.sent == [] and not [p for p in store.docs if p[0] == COLLECTION]

    def test_les_super_administrateurs_sont_aussi_administrateurs(self, client, mailer):
        assert ask(client, SUPER).status_code == 202
        assert mailer.sent[0][0] == SUPER

    def test_la_casse_de_l_adresse_n_a_pas_d_importance(self, client, mailer):
        ask(client, ADMIN.upper())
        assert mailer.sent[0][0] == ADMIN

    def test_un_nouveau_code_ne_se_demande_qu_apres_une_minute(self, client):
        assert ask(client).status_code == 202
        assert ask(client).status_code == 429

    def test_une_panne_d_envoi_ne_revele_pas_qui_est_administrateur(self, client, store):
        app.dependency_overrides[get_mailer] = lambda: FakeMailer(fail=True)
        reply = ask(client)
        assert reply.status_code == 202 and reply.json() == {"sent": True}  # comme pour une adresse inconnue

    def test_la_limite_par_ip_protege_contre_l_envoi_en_masse(self, client):
        codes = [ask(client, f"inconnu{i}@exemple.com").status_code for i in range(25)]
        assert codes[:20] == [202] * 20 and codes[20:] == [429] * 5


class TestVerification:
    def test_le_bon_code_donne_un_jeton_de_connexion_et_ne_sert_qu_une_fois(self, client, mailer, store):
        ask(client)
        code = mailer.last_code()
        reply = verify(client, code)
        assert reply.status_code == 200 and reply.json()["token"].startswith("token:")
        assert store.get(_key(ADMIN)) is None  # code détruit
        assert verify(client, code).status_code == 401  # rejouer ne marche pas

    def test_un_mauvais_code_est_refuse_et_compte_comme_un_essai(self, client, mailer, store):
        ask(client)
        wrong = "000000" if mailer.last_code() != "000000" else "111111"
        reply = verify(client, wrong)
        assert reply.status_code == 401 and reply.json()["detail"] == "Code incorrect ou expiré."
        assert store.get(_key(ADMIN))["attempts"] == 1

    def test_apres_cinq_essais_le_code_est_annule(self, client, mailer):
        ask(client)
        right = mailer.last_code()
        wrong = "000000" if right != "000000" else "111111"
        for _ in range(MAX_ATTEMPTS):
            verify(client, wrong)
        assert verify(client, right).status_code == 401  # même le bon code ne passe plus

    def test_un_code_expire_est_refuse(self, client, mailer, store):
        ask(client)
        store.set(_key(ADMIN), {"expiresAt": time.time() - 1}, merge=True)
        assert verify(client, mailer.last_code()).status_code == 401

    def test_une_adresse_qui_n_est_pas_administrateur_ne_passe_jamais(self, client, store):
        store.set(_key("etudiant@exemple.com"), {"hash": "x", "salt": "y", "expiresAt": time.time() + 600, "attempts": 0})
        assert verify(client, "123456", "etudiant@exemple.com").status_code == 401

    def test_un_code_mal_forme_est_refuse_sans_toucher_aux_donnees(self, client):
        for bad in ("12345", "1234567", "abcdef", "12 456"):
            assert verify(client, bad).status_code == 422

    def test_le_jeton_ouvre_un_compte_dont_l_adresse_est_confirmee(self, client, mailer, store):
        ask(client)
        verify(client, mailer.last_code())
        assert [a["email"] for a in store.accounts_data] == [ADMIN]


class TestRole:
    def test_me_distingue_le_super_administrateur(self, client, monkeypatch):
        monkeypatch.setattr(admin_module, "verify_token", lambda token, _s: {"email": token, "email_verified": True, "uid": "x"})
        assert client.get("/admin/me", headers={"Authorization": f"Bearer {SUPER}"}).json()["role"] == "super"
        assert client.get("/admin/me", headers={"Authorization": f"Bearer {ADMIN}"}).json()["role"] == "admin"


class TestSansServiceDEmail:
    def test_sans_service_d_email_regle_les_routes_n_existent_pas(self, store, mailer):
        app.dependency_overrides[get_store] = lambda: store
        app.dependency_overrides[get_mailer] = lambda: mailer
        app.dependency_overrides[get_settings] = lambda: Settings(admin_emails=ADMIN, admin_cache_seconds=0, _env_file=None)
        plain = TestClient(app)
        assert plain.post("/admin/auth/code", json={"email": ADMIN}).status_code == 404
        assert plain.post("/admin/auth/verify", json={"email": ADMIN, "code": "123456"}).status_code == 404
        assert mailer.sent == []  # et rien ne laisse deviner les adresses administrateurs
        app.dependency_overrides.clear()

    def test_brevo_suffit_aussi(self):
        assert Settings(brevo_api_key="k", mail_from_email="a@b.c", _env_file=None).mail_configured
        assert Settings(resend_api_key="k", mail_from_email="a@b.c", _env_file=None).mail_configured
        assert not Settings(resend_api_key="k", _env_file=None).mail_configured  # il faut aussi l'adresse d'expédition


class TestEnvoiParResend:
    def test_resend_envoie_le_message_sans_le_garder_ailleurs(self, monkeypatch):
        import httpx

        from app.mailer import ResendMailer

        sent = {}

        def fake_post(url, headers, json, timeout):
            sent.update(url=url, headers=headers, json=json)
            return httpx.Response(200, json={"id": "x"})

        monkeypatch.setattr(httpx, "post", fake_post)
        ResendMailer(Settings(resend_api_key="cle", mail_from_email="codes@plugstudy.test", _env_file=None)).send("a@exemple.com", "Sujet", "Texte 123456")
        assert sent["url"] == "https://api.resend.com/emails"
        assert sent["headers"]["Authorization"] == "Bearer cle"
        assert sent["json"]["to"] == ["a@exemple.com"] and sent["json"]["from"] == "PlugStudy <codes@plugstudy.test>"

    def test_un_refus_de_resend_est_une_erreur_d_envoi(self, monkeypatch):
        import httpx

        from app.mailer import ResendMailer

        monkeypatch.setattr(httpx, "post", lambda *a, **k: httpx.Response(403, json={}))
        with pytest.raises(MailError):
            ResendMailer(Settings(resend_api_key="cle", mail_from_email="codes@plugstudy.test", _env_file=None)).send("a@exemple.com", "S", "T")

    def test_le_choix_du_service_suit_la_cle_reglee(self):
        from app.mailer import BrevoMailer, ResendMailer, get_mailer

        assert isinstance(get_mailer(Settings(resend_api_key="k", mail_from_email="a@b.c", _env_file=None)), ResendMailer)
        assert isinstance(get_mailer(Settings(brevo_api_key="k", mail_from_email="a@b.c", _env_file=None)), BrevoMailer)


class TestDurcissement:
    def test_l_empreinte_depend_de_la_cle_secrete_du_serveur(self, store):
        from app.admin_auth import _hash

        assert _hash("123456", "sel", b"cle-a") != _hash("123456", "sel", b"cle-b")
        assert _hash("123456", "sel", b"cle-a") == _hash("123456", "sel", b"cle-a")
        assert Settings(admin_code_secret="s", _env_file=None).code_key == b"s"
        assert Settings(firebase_credentials_json="{}", _env_file=None).code_key == b"{}"

    def test_cinq_erreurs_detruisent_le_code(self, client, mailer, store):
        ask(client)
        right = mailer.last_code()
        wrong = "000000" if right != "000000" else "111111"
        for _ in range(MAX_ATTEMPTS):
            verify(client, wrong)
        assert store.get(_key(ADMIN)) is None  # détruit : il faut en redemander un
        assert verify(client, right).status_code == 401

    def test_des_essais_simultanes_ne_servent_le_code_qu_une_fois(self, client, mailer):
        import concurrent.futures

        ask(client)
        code = mailer.last_code()
        with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
            codes = list(pool.map(lambda _: verify(client, code).status_code, range(8)))
        assert codes.count(200) == 1 and codes.count(401) == 7

    def test_le_journal_garde_les_connexions_sans_rien_de_sensible(self, client, mailer, store):
        ask(client)
        code = mailer.last_code()
        wrong = "000000" if code != "000000" else "111111"
        verify(client, wrong)
        verify(client, code)
        ask(client, "inconnu@exemple.com")
        events = [(doc["event"], doc["admin"]) for path, doc in store.docs.items() if path[0] == "adminAuthLogs"]
        assert sorted(events) == sorted([("code_requested", True), ("login_failed", True), ("login_ok", True), ("code_requested", False)])
        dump = json.dumps([doc for path, doc in store.docs.items() if path[0] == "adminAuthLogs"])
        assert ADMIN not in dump and "inconnu@" not in dump and code not in dump  # ni adresse ni code
        assert all(len(doc["emailHash"]) == 16 for path, doc in store.docs.items() if path[0] == "adminAuthLogs")

    def test_la_reponse_ne_depend_pas_de_l_envoi_de_l_e_mail(self, client, mailer):
        """L'e-mail part après la réponse : l'envoi (lent) ne se voit pas dans le temps de réponse d'un administrateur."""
        import time as _time

        class Slow(FakeMailer):
            def send(self, to, subject, text):
                _time.sleep(0.4)
                super().send(to, subject, text)

        slow = Slow()
        app.dependency_overrides[get_mailer] = lambda: slow
        start = _time.perf_counter()
        ask(client)
        # TestClient exécute la tâche d'arrière-plan avant de rendre la main : on vérifie surtout que le message est bien parti.
        assert len(slow.sent) == 1 and _time.perf_counter() - start >= 0.4

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Réglages lus dans l'environnement (ou dans backend/.env en local). Aucune clé n'est écrite dans le code."""

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # Firebase : le même projet que le frontend. Les identifiants viennent d'un compte de service.
    firebase_project_id: str = ""
    firebase_credentials_json: str = ""  # contenu JSON du compte de service (variable secrète sur Render)

    # API RodiumAI (compatible OpenAI : /chat/completions et /embeddings).
    rodiumai_base_url: str = ""
    rodiumai_api_key: str = ""
    rodium_model_strong: str = "anthropic/claude-haiku-5-5"  # extraction des notions, génération du quiz
    rodium_model_fast: str = "anthropic/claude-haiku-5-5"  # résumés et réponses de l'assistant
    rodium_model_embedding: str = "text-embedding-3-small"
    # Modèle de secours (facultatif) : essayé quand le modèle principal est indisponible ou répond de façon inutilisable.
    # Si le fallback a un autre tarif, l'ajouter aussi à RODI_RATES.
    rodium_model_fallback: str = ""
    # Les embeddings ne servent qu'à l'assistant (caché dans le MVP) : désactivés pour gagner du temps et de l'argent.
    rodium_embeddings_enabled: bool = False
    rodium_timeout_seconds: float = 120.0
    # anthropic/claude-haiku-5-5 est un modèle « à réflexion » : les jetons de réflexion comptent dans la limite de sortie.
    # Sans marge, il s'arrête avant d'écrire sa réponse. Cette marge s'ajoute à la limite demandée par chaque appel.
    rodium_reasoning_budget: int = 6000
    # « Mode JSON » de l'API : désactivé, car la passerelle renvoie une réponse vide avec ce modèle. Le prompt demande
    # déjà du JSON et parse_json sait lire une réponse entourée de ```json … ```.
    rodium_json_mode: bool = False

    # Sécurité et limites.
    allowed_origins: str = "http://localhost:3000"  # séparées par des virgules
    max_upload_mb: int = 20  # même limite que le frontend (importProblem)
    ocr_min_chars: int = 80  # en dessous, une photo ou un scan lu par l'IA est considéré comme illisible
    ocr_max_pages: int = 15  # pages d'un PDF scanné lues par l'IA (les suivantes sont ignorées)
    ocr_workers: int = 3  # pages lues en même temps
    ocr_image_max_px: int = 1800  # côté le plus long d'une image envoyée à l'IA
    min_text_chars: int = 200  # en dessous, le fichier est considéré comme illisible (PDF scanné, photo…)
    rate_limit_per_minute: int = 20
    # Plafond de jetons d'IA par étudiant et par jour (UTC), compté dans Firestore (survit aux redémarrages) ; 0 = sans plafond.
    daily_token_limit: int = 1_500_000
    # Cours en préparation en même temps sur ce serveur (au-delà : « réessaie dans un instant »).
    max_concurrent_processing: int = 3

    # Administration : adresses e-mail (séparées par des virgules) des comptes qui ont le rôle administrateur.
    # Le rôle se donne en ajoutant l'adresse ici (variable d'environnement sur Render), jamais depuis l'application.
    admin_emails: str = ""
    super_admin_emails: str = ""  # administrateurs principaux (comptent aussi comme administrateurs)
    # Connexion de l'administration par code à 6 chiffres envoyé par e-mail. Les routes n'existent (404) que si un service
    # d'e-mail est réglé : Resend (RESEND_API_KEY) ou Brevo (BREVO_API_KEY), avec MAIL_FROM_EMAIL. L'envoi passe par une API
    # HTTPS : le plan gratuit de Render bloque le SMTP direct.
    # Clé secrète qui signe l'empreinte (HMAC) des codes de connexion. À défaut : la clé du compte de service Firebase,
    # déjà secrète sur le serveur. Sans l'une ni l'autre, seul le sel protège l'empreinte.
    admin_code_secret: str = ""
    resend_api_key: str = ""
    brevo_api_key: str = ""
    mail_from_email: str = ""  # adresse d'expédition (domaine validé chez Resend, ou expéditeur validé chez Brevo)
    mail_from_name: str = "PlugStudy"
    # Rappels de révision par e-mail : sans CRON_SECRET, la route /reminders/run n'existe pas.
    cron_secret: str = ""
    app_url: str = "https://plugstudy.vercel.app"  # adresse de l'application, dans le lien des e-mails
    reminder_grace_hours: int = 3  # un rappel manqué à l'heure dite part encore dans les heures qui suivent
    reminder_max_per_run: int = 500
    # Tarif RODI par million de jetons, par modèle : {"nom/du-modele": [entrée, sortie]}. Sans tarif, l'administration
    # compte les jetons au lieu des RODI.
    rodi_rates: str = ""
    # Solde RODI restant (à mettre à jour après chaque recharge) ; vide = non affiché.
    rodi_balance: float | None = None
    xof_per_rodi: float = 1.0  # 1 RODI = 1 XOF à la recharge
    admin_cache_seconds: int = 60  # les données de l'administration sont relues au plus une fois par minute

    # Pipeline.
    max_notions: int = 18
    max_questions: int = 8
    window_chars: int = 12000
    max_windows: int = 8

    @property
    def code_key(self) -> bytes:
        return (self.admin_code_secret or self.firebase_credentials_json or "plugstudy-admin-code").encode()

    @property
    def mail_configured(self) -> bool:
        return bool((self.resend_api_key or self.brevo_api_key) and self.mail_from_email)

    @property
    def admins(self) -> set[str]:
        listed = f"{self.admin_emails},{self.super_admin_emails}"
        return {email.strip().lower() for email in listed.split(",") if email.strip()}

    @property
    def super_admins(self) -> set[str]:
        return {email.strip().lower() for email in self.super_admin_emails.split(",") if email.strip()}

    @property
    def rates(self) -> dict[str, tuple[float, float]]:
        import json

        try:
            raw = json.loads(self.rodi_rates) if self.rodi_rates.strip() else {}
            return {str(model): (float(pair[0]), float(pair[1])) for model, pair in raw.items()}
        except (ValueError, TypeError, IndexError, AttributeError):
            return {}

    @property
    def origins(self) -> list[str]:
        return [origin.strip() for origin in self.allowed_origins.split(",") if origin.strip()]

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_mb * 1024 * 1024


@lru_cache
def get_settings() -> Settings:
    return Settings()


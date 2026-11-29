"""Connexion de l'administration par e-mail et code à 6 chiffres (écran 39), sans mot de passe.

1. `POST /admin/auth/code` : si l'adresse est celle d'un administrateur, un code à 6 chiffres lui est envoyé. La réponse est
   la même pour toute adresse : on ne révèle jamais quelles adresses sont administrateurs.
2. `POST /admin/auth/verify` : le bon code (valable 10 minutes, 5 essais, usage unique) donne un jeton de connexion Firebase.
   Le frontend s'en sert pour ouvrir la session ; ensuite, comme pour tout compte, `/admin/...` vérifie le rôle.

Le code n'est jamais gardé en clair : seul son hachage salé est écrit dans `adminCodes` (collection fermée aux clients).
"""

from __future__ import annotations

import hashlib
import hmac
import logging
import secrets
import time
from collections import defaultdict, deque

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field

from app.auth import get_store
from app.config import Settings, get_settings
from app.mailer import MailError, Mailer, get_mailer
from app.store import Store

log = logging.getLogger("plugstudy.adminauth")

def code_login_enabled(settings: Settings = Depends(get_settings)) -> None:
    """Ces routes n'existent (404) que si un service d'e-mail est réglé : sans lui, la réponse laisserait deviner les adresses administrateurs."""
    if not settings.mail_configured:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Introuvable.")


router = APIRouter(prefix="/admin/auth", tags=["administration"], dependencies=[Depends(code_login_enabled)])

COLLECTION = "adminCodes"
CODE_LIFETIME_SECONDS = 600  # un code vaut 10 minutes
MAX_ATTEMPTS = 5  # puis il est annulé
RESEND_AFTER_SECONDS = 60
MAX_CODES_PER_HOUR = 5


class _Window:
    """Limite en mémoire : au plus `limit` actions par fenêtre, par clé (adresse ou IP)."""

    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def hit(self, key: str, limit: int, seconds: int) -> bool:
        now = time.monotonic()
        hits = self._hits[key]
        while hits and now - hits[0] > seconds:
            hits.popleft()
        if len(hits) >= limit:
            return False
        hits.append(now)
        return True


_by_email, _by_ip = _Window(), _Window()


class CodeRequest(BaseModel):
    email: str = Field(min_length=5, max_length=200)


class VerifyRequest(BaseModel):
    email: str = Field(min_length=5, max_length=200)
    code: str = Field(min_length=6, max_length=6, pattern=r"^\d{6}$")


def _key(email: str) -> tuple[str, str]:
    return (COLLECTION, hashlib.sha256(email.strip().lower().encode()).hexdigest())


def _hash(code: str, salt: str) -> str:
    return hashlib.sha256(f"{salt}:{code}".encode()).hexdigest()


def _ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "")
    return forwarded.split(",")[0].strip() or (request.client.host if request.client else "?")


@router.post("/code", status_code=status.HTTP_202_ACCEPTED)
def send_code(
    body: CodeRequest,
    request: Request,
    store: Store = Depends(get_store),
    mailer: Mailer = Depends(get_mailer),
    settings: Settings = Depends(get_settings),
) -> dict[str, bool]:
    email = body.email.strip().lower()
    if not _by_ip.hit(_ip(request), 20, 3600):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Trop de demandes. Réessaie dans un moment.")
    if not _by_email.hit(email, 1, RESEND_AFTER_SECONDS):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Attends une minute avant de demander un nouveau code.")
    if not _by_email.hit(f"h:{email}", MAX_CODES_PER_HOUR, 3600):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Trop de codes demandés. Réessaie plus tard.")

    if email in settings.admins:
        code = f"{secrets.randbelow(1_000_000):06d}"
        salt = secrets.token_hex(8)
        try:
            mailer.send(
                email,
                "Ton code de connexion PlugStudy",
                f"Ton code de connexion à l'administration PlugStudy : {code}\n\n"
                "Il est valable 10 minutes. Si tu ne l'as pas demandé, ignore ce message.",
            )
        except MailError as error:
            # Même réponse que pour une adresse inconnue : une panne d'envoi ne doit pas révéler qui est administrateur.
            log.error("code non envoyé : %s", error)
            return {"sent": True}
        store.set(_key(email), {"hash": _hash(code, salt), "salt": salt, "expiresAt": time.time() + CODE_LIFETIME_SECONDS, "attempts": 0})
    return {"sent": True}  # même réponse pour toute adresse


@router.post("/verify")
def verify_code(
    body: VerifyRequest,
    request: Request,
    store: Store = Depends(get_store),
    settings: Settings = Depends(get_settings),
) -> dict[str, str]:
    email = body.email.strip().lower()
    refused = HTTPException(status.HTTP_401_UNAUTHORIZED, "Code incorrect ou expiré.")
    if not _by_ip.hit(f"v:{_ip(request)}", 30, 600):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Trop d'essais. Réessaie dans un moment.")
    record = store.get(_key(email)) if email in settings.admins else None
    if not record or record.get("expiresAt", 0) < time.time() or record.get("attempts", 0) >= MAX_ATTEMPTS:
        raise refused
    if not hmac.compare_digest(str(record.get("hash", "")), _hash(body.code, str(record.get("salt", "")))):
        store.set(_key(email), {"attempts": record.get("attempts", 0) + 1}, merge=True)
        raise refused
    store.delete(_key(email))  # un code ne sert qu'une fois
    try:
        return {"token": store.custom_token(store.find_or_create_account(email))}
    except Exception:  # noqa: BLE001
        log.exception("jeton de connexion impossible")
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "La connexion est momentanément indisponible.") from None

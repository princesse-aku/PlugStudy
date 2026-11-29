"""Envoi d'e-mails (code de connexion de l'administration) par l'API de Resend ou de Brevo.

Le plan gratuit de Render bloque l'envoi SMTP direct : on passe par une API HTTPS. Le corps du message n'est jamais journalisé.
"""

from __future__ import annotations

import logging
from typing import Protocol

from fastapi import Depends

from app.config import Settings, get_settings

log = logging.getLogger("plugstudy.mailer")


class MailError(Exception):
    """L'e-mail n'a pas pu être envoyé (service non configuré ou refusé)."""


class Mailer(Protocol):
    def send(self, to: str, subject: str, text: str) -> None: ...


class BrevoMailer:
    URL = "https://api.brevo.com/v3/smtp/email"

    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    def send(self, to: str, subject: str, text: str) -> None:
        if not self._settings.brevo_api_key or not self._settings.mail_from_email:
            raise MailError("L'envoi d'e-mails n'est pas configuré.")
        import httpx

        try:
            response = httpx.post(
                self.URL,
                headers={"api-key": self._settings.brevo_api_key, "accept": "application/json"},
                json={
                    "sender": {"email": self._settings.mail_from_email, "name": self._settings.mail_from_name},
                    "to": [{"email": to}],
                    "subject": subject,
                    "textContent": text,
                },
                timeout=15,
            )
        except httpx.HTTPError as error:
            raise MailError(f"Envoi impossible ({type(error).__name__}).") from error
        if response.status_code >= 300:
            log.error("Brevo a refusé l'envoi (code %s)", response.status_code)
            raise MailError("Le service d'e-mail a refusé l'envoi.")


class ResendMailer:
    URL = "https://api.resend.com/emails"

    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    def send(self, to: str, subject: str, text: str) -> None:
        if not self._settings.resend_api_key or not self._settings.mail_from_email:
            raise MailError("L'envoi d'e-mails n'est pas configuré.")
        import httpx

        sender = self._settings.mail_from_email
        if "<" not in sender:
            sender = f"{self._settings.mail_from_name} <{sender}>"
        try:
            response = httpx.post(
                self.URL,
                headers={"Authorization": f"Bearer {self._settings.resend_api_key}"},
                json={"from": sender, "to": [to], "subject": subject, "text": text},
                timeout=15,
            )
        except httpx.HTTPError as error:
            raise MailError(f"Envoi impossible ({type(error).__name__}).") from error
        if response.status_code >= 300:
            log.error("Resend a refusé l'envoi (code %s)", response.status_code)
            raise MailError("Le service d'e-mail a refusé l'envoi.")


def get_mailer(settings: Settings = Depends(get_settings)) -> Mailer:
    """Resend si sa clé est réglée, sinon Brevo."""
    return ResendMailer(settings) if settings.resend_api_key else BrevoMailer(settings)

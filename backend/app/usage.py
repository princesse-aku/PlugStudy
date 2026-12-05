"""Suivi de la consommation d'IA pour l'administration.

Chaque appel à l'IA enregistre un document dans `aiUsageLogs` : étudiant, date, activité, modèle, jetons et RODI débités.
**Ni le texte envoyé ni la réponse ne sont gardés.** Les documents sont écrits par le backend et lus seulement par
l'administration (voir firestore.rules).
"""

from __future__ import annotations

import logging
import time
from typing import Any

from app.ai import AIClient, AIError, Role
from app.config import Settings
from app.store import Store

log = logging.getLogger("plugstudy.usage")

COLLECTION = ("aiUsageLogs",)

# Les quatre activités de l'écran « Consommation RODI » (écran 44).
EXTRACTION = "extraction"  # extraction et classement des notions
SUMMARY_QUIZ = "summary_quiz"  # résumé, quiz, reformulations et corrections
EMBEDDINGS = "embeddings"
ASSISTANT = "assistant"
ACTIVITIES = (EXTRACTION, SUMMARY_QUIZ, EMBEDDINGS, ASSISTANT)


def activity_of(system: str) -> str:
    """L'activité d'un appel, d'après le début de sa consigne système."""
    if system.startswith(("Tu extrais", "Tu transcris")):
        return EXTRACTION
    if system.startswith("Tu es l'assistant"):
        return ASSISTANT
    return SUMMARY_QUIZ  # résumé, fusion, questions, correction d'une réponse écrite, reformulation


def rodi_of(settings: Settings, model: str, tokens_in: int, tokens_out: int) -> float | None:
    """RODI débités d'après le tarif du modèle (par million de jetons) ; None sans tarif connu."""
    rate = settings.rates.get(model)
    if rate is None:
        return None
    return round((tokens_in * rate[0] + tokens_out * rate[1]) / 1_000_000, 4)


class QuotaExceeded(AIError):
    """L'étudiant a atteint son plafond quotidien de jetons d'IA."""


def quota_key(uid: str, now: float | None = None) -> tuple[str, str]:
    day = time.strftime("%Y%m%d", time.gmtime(now if now is not None else time.time()))
    return ("aiQuota", f"{uid}_{day}")


def check_quota(store: Store, settings: Settings, uid: str) -> None:
    """Refuse un nouvel appel à l'IA si l'étudiant a déjà dépensé son plafond du jour (compteur durable dans Firestore)."""
    limit = settings.daily_token_limit
    if limit <= 0:
        return
    doc = store.get(quota_key(uid))
    if doc and doc.get("tokens", 0) >= limit:
        raise QuotaExceeded("Plafond quotidien d'IA atteint.")


class MeteredAI:
    """Enveloppe un client d'IA : chaque appel est consigné pour l'étudiant `uid`, sans garder son contenu."""

    def __init__(self, inner: AIClient, store: Store, settings: Settings, uid: str) -> None:
        self._inner = inner
        self._store = store
        self._settings = settings
        self._uid = uid

    def _record(self, activity: str) -> None:
        usage_of = getattr(self._inner, "last_usage", None)
        usage = usage_of() if callable(usage_of) else None
        if not usage:
            return
        model, tokens_in, tokens_out = usage
        try:
            self._store.add_to(quota_key(self._uid), {"uid": self._uid}, {"tokens": tokens_in + tokens_out})
        except Exception:  # noqa: BLE001
            log.exception("compteur quotidien impossible")
        try:
            self._store.add(
                COLLECTION,
                {
                    "uid": self._uid,
                    "at": int(time.time() * 1000),
                    "activity": activity,
                    "model": model,
                    "tokensIn": tokens_in,
                    "tokensOut": tokens_out,
                    "rodi": rodi_of(self._settings, model, tokens_in, tokens_out),
                },
            )
        except Exception:  # noqa: BLE001 - le suivi ne doit jamais faire échouer le travail de l'étudiant
            log.exception("suivi de la consommation impossible")

    def complete_json(self, *, role: Role, system: str, user: str, max_tokens: int = 2000) -> dict[str, Any]:
        check_quota(self._store, self._settings, self._uid)
        try:
            return self._inner.complete_json(role=role, system=system, user=user, max_tokens=max_tokens)
        finally:
            self._record(activity_of(system))  # un appel refusé ou tronqué a quand même coûté des jetons

    def transcribe(self, image: bytes, language: str = "fr") -> str:
        check_quota(self._store, self._settings, self._uid)
        try:
            return self._inner.transcribe(image, language)
        finally:
            self._record(EXTRACTION)  # la lecture des images fait partie de l'analyse du cours

    def embed(self, texts: list[str]) -> list[list[float]]:
        check_quota(self._store, self._settings, self._uid)
        try:
            return self._inner.embed(texts)
        finally:
            self._record(EMBEDDINGS)

    def last_usage(self) -> tuple[str, int, int] | None:
        usage_of = getattr(self._inner, "last_usage", None)
        return usage_of() if callable(usage_of) else None

"""Suivi de la consommation d'IA pour l'administration.

Chaque appel à l'IA enregistre un document dans `aiUsageLogs` : étudiant, date, activité, modèle, jetons et RODI débités.
**Ni le texte envoyé ni la réponse ne sont gardés.** Les documents sont écrits par le backend et lus seulement par
l'administration (voir firestore.rules).
"""

from __future__ import annotations

import logging
import time
from typing import Any

from app.ai import AIClient, Role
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
    if system.startswith("Tu extrais"):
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
        try:
            return self._inner.complete_json(role=role, system=system, user=user, max_tokens=max_tokens)
        finally:
            self._record(activity_of(system))  # un appel refusé ou tronqué a quand même coûté des jetons

    def embed(self, texts: list[str]) -> list[list[float]]:
        try:
            return self._inner.embed(texts)
        finally:
            self._record(EMBEDDINGS)

    def last_usage(self) -> tuple[str, int, int] | None:
        usage_of = getattr(self._inner, "last_usage", None)
        return usage_of() if callable(usage_of) else None

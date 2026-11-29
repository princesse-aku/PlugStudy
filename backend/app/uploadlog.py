"""Suivi des envois de cours pour l'administration.

Un document par cours envoyé dans `uploadLogs` : étudiant, date, format, nombre de pages, état de l'analyse et cause de
l'erreur. **Ni le nom ni le contenu du fichier ne sont gardés.** Écrit par le backend, lu par l'administration seulement.
"""

from __future__ import annotations

import logging
import time
from typing import Any

from app.store import Store

log = logging.getLogger("plugstudy.uploadlog")

COLLECTION = "uploadLogs"
PROCESSING = "processing"
ANALYSED = "analysed"
ERROR = "error"


def log_id(uid: str, course_id: str) -> tuple[str, str]:
    return (COLLECTION, f"{uid}_{course_id}")


def record_upload(store: Store, uid: str, course_id: str, **fields: Any) -> None:
    """Crée ou complète le suivi de cet envoi. Ne lève jamais : le suivi ne doit pas bloquer l'étudiant."""
    try:
        data = {"uid": uid, "courseId": course_id, **fields}
        if "at" not in fields:
            existing = store.get(log_id(uid, course_id))
            if not existing or "at" not in existing:
                data["at"] = int(time.time() * 1000)
        store.set(log_id(uid, course_id), data, merge=True)
    except Exception:  # noqa: BLE001
        log.exception("suivi de l'envoi impossible")

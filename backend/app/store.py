"""Accès aux données : Firestore en production, mémoire dans les tests.

Tout est rangé sous users/{uid}, comme le frontend et firestore.rules. Le backend écrit avec le SDK Admin
(il contourne les règles) : il ne touche donc qu'au chemin de l'étudiant identifié par son jeton.
"""

from __future__ import annotations

import json
from typing import Any, Protocol

Path = tuple[str, ...]

# Documents de suivi de l'administration, rangés par étudiant (champ `uid`) : supprimés avec son compte.
LOG_COLLECTIONS = ("uploadLogs", "aiUsageLogs", "aiQuota")


class Store(Protocol):
    def get(self, path: Path) -> dict[str, Any] | None: ...

    def set(self, path: Path, data: dict[str, Any], merge: bool = False) -> None: ...

    def set_many(self, items: list[tuple[Path, dict[str, Any]]]) -> None: ...

    def list(self, path: Path) -> list[dict[str, Any]]: ...

    def preparing_courses(self) -> list[tuple[Path, dict[str, Any]]]: ...

    def delete_user(self, uid: str) -> None: ...

    def delete_course(self, uid: str, course_id: str) -> None: ...

    def email_of(self, uid: str) -> str | None: ...

    # --- Suivi pour l'administration (documents écrits par le backend seulement) ---
    def add(self, collection: Path, data: dict[str, Any]) -> str: ...

    def query_since(self, collection: Path, field: str, since: float) -> list[dict[str, Any]]: ...

    def add_to(self, path: Path, data: dict[str, Any], counters: dict[str, float]) -> dict[str, Any]: ...

    def list_group(self, name: str) -> list[tuple[Path, dict[str, Any]]]: ...

    def accounts(self) -> list[dict[str, Any]]: ...

    def delete(self, path: Path) -> None: ...

    # --- Connexion de l'administration par code (voir app/admin_auth.py) ---
    def find_or_create_account(self, email: str) -> str: ...

    def custom_token(self, uid: str) -> str: ...


def course_path(uid: str, course_id: str, *rest: str) -> Path:
    return ("users", uid, "courses", course_id, *rest)


class MemoryStore:
    """Version en mémoire, pour les tests."""

    def __init__(self) -> None:
        self.docs: dict[Path, dict[str, Any]] = {}
        self.deleted_users: list[str] = []  # comptes supprimés (les tests le lisent)
        self.accounts_data: list[dict[str, Any]] = []  # comptes de connexion (les tests les posent)
        self._counter = 0

    def get(self, path: Path) -> dict[str, Any] | None:
        doc = self.docs.get(path)
        return None if doc is None else json.loads(json.dumps(doc))

    def set(self, path: Path, data: dict[str, Any], merge: bool = False) -> None:
        clean = json.loads(json.dumps(data))
        self.docs[path] = {**self.docs.get(path, {}), **clean} if merge else clean

    def set_many(self, items: list[tuple[Path, dict[str, Any]]]) -> None:
        for path, data in items:
            self.set(path, data)

    def list(self, path: Path) -> list[dict[str, Any]]:
        depth = len(path) + 1
        return [
            {**json.loads(json.dumps(doc)), "id": doc_path[-1]}
            for doc_path, doc in self.docs.items()
            if len(doc_path) == depth and doc_path[: len(path)] == path
        ]

    def preparing_courses(self) -> list[tuple[Path, dict[str, Any]]]:
        return [
            (path, json.loads(json.dumps(doc)))
            for path, doc in self.docs.items()
            if len(path) == 4 and path[0] == "users" and path[2] == "courses" and doc.get("status") == "preparing"
        ]

    def delete_user(self, uid: str) -> None:
        for path in [path for path in self.docs if path[:2] == ("users", uid) or (path[0] in LOG_COLLECTIONS and self.docs[path].get("uid") == uid)]:
            del self.docs[path]
        self.deleted_users.append(uid)

    def email_of(self, uid: str) -> str | None:
        for account in self.accounts_data:
            if account.get("uid") == uid and account.get("emailVerified", True) and not account.get("disabled"):
                return str(account.get("email") or "") or None
        return None

    def delete_course(self, uid: str, course_id: str) -> None:
        course = ("users", uid, "courses", course_id)
        for path in list(self.docs):
            under_course = path[:4] == course
            plan = path == ("users", uid, "plans", course_id)
            attempt = path[:3] == ("users", uid, "attempts") and self.docs[path].get("courseId") == course_id
            if under_course or plan or attempt:
                del self.docs[path]

    def add(self, collection: Path, data: dict[str, Any]) -> str:
        self._counter += 1
        doc_id = f"auto{self._counter:06d}"
        self.set((*collection, doc_id), data)
        return doc_id

    def add_to(self, path: Path, data: dict[str, Any], counters: dict[str, float]) -> dict[str, Any]:
        """Ajoute aux compteurs d'un document (créé si besoin) et rend le document à jour."""
        doc = {**self.docs.get(path, {}), **json.loads(json.dumps(data))}
        for field, amount in counters.items():
            doc[field] = doc.get(field, 0) + amount
        self.docs[path] = doc
        return json.loads(json.dumps(doc))

    def query_since(self, collection: Path, field: str, since: float) -> list[dict[str, Any]]:
        found = []
        for path, doc in self.docs.items():
            if len(path) == len(collection) + 1 and path[: len(collection)] == collection and doc.get(field, 0) >= since:
                found.append({**json.loads(json.dumps(doc)), "id": path[-1]})
        return found

    def list_group(self, name: str) -> list[tuple[Path, dict[str, Any]]]:
        return [
            (path, json.loads(json.dumps(doc)))
            for path, doc in self.docs.items()
            if len(path) >= 2 and path[-2] == name
        ]

    def accounts(self) -> list[dict[str, Any]]:
        return [dict(account) for account in self.accounts_data]

    def delete(self, path: Path) -> None:
        self.docs.pop(path, None)

    def find_or_create_account(self, email: str) -> str:
        for account in self.accounts_data:
            if account.get("email", "").lower() == email.lower():
                return str(account["uid"])
        uid = f"uid-{len(self.accounts_data) + 1}"
        self.accounts_data.append({"uid": uid, "email": email, "name": "", "createdAt": 0, "lastSignInAt": 0})
        return uid

    def custom_token(self, uid: str) -> str:
        return f"token:{uid}"


class FirestoreStore:
    """Firestore via le SDK Admin."""

    def __init__(self, client: Any) -> None:
        self._client = client

    def _ref(self, path: Path) -> Any:
        return self._client.document("/".join(path))

    def get(self, path: Path) -> dict[str, Any] | None:
        snapshot = self._ref(path).get()
        return snapshot.to_dict() if snapshot.exists else None

    def set(self, path: Path, data: dict[str, Any], merge: bool = False) -> None:
        self._ref(path).set(data, merge=merge)

    def set_many(self, items: list[tuple[Path, dict[str, Any]]]) -> None:
        # Un lot Firestore accepte au plus 500 écritures.
        for start in range(0, len(items), 400):
            batch = self._client.batch()
            for path, data in items[start : start + 400]:
                batch.set(self._ref(path), data)
            batch.commit()

    def list(self, path: Path) -> list[dict[str, Any]]:
        collection = self._client.collection("/".join(path))
        return [{**doc.to_dict(), "id": doc.id} for doc in collection.stream()]

    def preparing_courses(self) -> list[tuple[Path, dict[str, Any]]]:
        # Parcours par étudiant (une requête par étudiant) : évite d'exiger un index de groupe de collections.
        found: list[tuple[Path, dict[str, Any]]] = []
        for user in self._client.collection("users").list_documents():
            query = user.collection("courses").where("status", "==", "preparing")
            for doc in query.stream():
                found.append((("users", user.id, "courses", doc.id), doc.to_dict() or {}))
        return found

    def delete_user(self, uid: str) -> None:
        """Supprime tout ce que l'étudiant a dans Firestore (users/{uid} et tout ce qu'il contient), puis son compte de connexion."""
        from firebase_admin import auth

        self._client.recursive_delete(self._client.document(f"users/{uid}"))
        for collection in LOG_COLLECTIONS:  # le suivi de l'administration disparaît avec le compte
            for doc in self._client.collection(collection).where(filter=_field_filter("uid", "==", uid)).stream():
                doc.reference.delete()
        try:
            auth.delete_user(uid)
        except auth.UserNotFoundError:
            pass  # déjà supprimé : le résultat voulu

    def email_of(self, uid: str) -> str | None:
        """L'adresse confirmée du compte de connexion (jamais un champ écrit par l'étudiant), ou None."""
        from firebase_admin import auth

        try:
            user = auth.get_user(uid)
        except auth.UserNotFoundError:
            return None
        return user.email if user.email and user.email_verified and not user.disabled else None

    def delete_course(self, uid: str, course_id: str) -> None:
        """Supprime un cours et tout ce qu'il contient (notions, questions, passages, messages), son planning et ses quiz.
        Les minutes de révision (`sessions`) restent : elles font partie de l'activité de l'étudiant."""
        self._client.recursive_delete(self._client.document(f"users/{uid}/courses/{course_id}"))
        self._client.document(f"users/{uid}/plans/{course_id}").delete()
        for doc in self._client.collection(f"users/{uid}/attempts").where(filter=_field_filter("courseId", "==", course_id)).stream():
            doc.reference.delete()

    def add(self, collection: Path, data: dict[str, Any]) -> str:
        _, ref = self._client.collection("/".join(collection)).add(data)
        return ref.id

    def query_since(self, collection: Path, field: str, since: float) -> list[dict[str, Any]]:
        query = self._client.collection("/".join(collection)).where(filter=_field_filter(field, ">=", since))
        return [{**_plain(doc.to_dict() or {}), "id": doc.id} for doc in query.stream()]

    def add_to(self, path: Path, data: dict[str, Any], counters: dict[str, float]) -> dict[str, Any]:
        from google.cloud.firestore_v1 import Increment

        ref = self._ref(path)
        ref.set({**data, **{field: Increment(amount) for field, amount in counters.items()}}, merge=True)
        return _plain((ref.get().to_dict()) or {})

    def delete(self, path: Path) -> None:
        self._ref(path).delete()

    def find_or_create_account(self, email: str) -> str:
        """Le compte de connexion de cette adresse (créé si besoin), avec l'adresse marquée confirmée : le code reçu le prouve."""
        from firebase_admin import auth

        try:
            user = auth.get_user_by_email(email)
            if not user.email_verified:
                auth.update_user(user.uid, email_verified=True)
            return user.uid
        except auth.UserNotFoundError:
            return auth.create_user(email=email, email_verified=True).uid

    def custom_token(self, uid: str) -> str:
        from firebase_admin import auth

        token = auth.create_custom_token(uid)
        return token.decode() if isinstance(token, bytes) else str(token)

    def list_group(self, name: str) -> list[tuple[Path, dict[str, Any]]]:
        """Tous les documents d'une sous-collection (courses, attempts…) de tous les étudiants, avec leur chemin."""
        return [(tuple(doc.reference.path.split("/")), _plain(doc.to_dict() or {})) for doc in self._client.collection_group(name).stream()]

    def accounts(self) -> list[dict[str, Any]]:
        """Les comptes de connexion (Firebase Authentication) : e-mail, nom, date d'inscription, dernière connexion."""
        from firebase_admin import auth

        found: list[dict[str, Any]] = []
        page = auth.list_users()
        while page is not None:
            for user in page.users:
                meta = user.user_metadata
                found.append(
                    {
                        "uid": user.uid,
                        "email": user.email or "",
                        "name": user.display_name or "",
                        "createdAt": int(meta.creation_timestamp or 0),  # millisecondes
                        "lastSignInAt": int(meta.last_sign_in_timestamp or 0),
                        "disabled": bool(user.disabled),
                    }
                )
            page = page.get_next_page()
        return found


def _field_filter(field: str, op: str, value: Any) -> Any:
    from google.cloud.firestore_v1.base_query import FieldFilter

    return FieldFilter(field, op, value)


def _plain(value: Any) -> Any:
    """Dates Firestore → millisecondes, pour que les données se lisent et se comparent comme du JSON."""
    from datetime import datetime

    if isinstance(value, datetime):
        return int(value.timestamp() * 1000)
    if isinstance(value, dict):
        return {key: _plain(item) for key, item in value.items()}
    if isinstance(value, list):
        return [_plain(item) for item in value]
    return value

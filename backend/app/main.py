"""API PlugStudy (FastAPI).

POST /courses/{id}/process     envoie le fichier d'un cours ; la préparation se fait en arrière-plan
POST /courses/{id}/assistant   répond à une question avec les seuls passages du cours
GET  /health                   vérification de santé (Render)

Toutes les routes de cours demandent le jeton Firebase de l'étudiant (en-tête Authorization: Bearer …).
"""

from __future__ import annotations

import hmac
import logging
import re
import threading
import time
from functools import lru_cache

from fastapi import BackgroundTasks, Depends, FastAPI, File, Form, Header, HTTPException, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from app.ai import AIClient, AIError, RodiumClient
from app.admin import router as admin_router
from app.admin_auth import router as admin_auth_router
from app.auth import current_uid, get_store
from app.config import Settings, get_settings
from app.extract import ALLOWED_EXTENSIONS, extension_of
from app.generate import answer_question, chat_answer, grade_written_answer, not_found_message, rephrase_questions
from app.pipeline import process_course
from app.mailer import Mailer, get_mailer
from app.recovery import recover_in_background
from app.reminders import run_reminders
from app.retrieval import top_by_embedding, top_by_words
from app.store import Store, course_path
from app.usage import MeteredAI, QuotaExceeded, check_quota

COURSE_ID = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
PROCESSING_LOCK_SECONDS = 600  # un cours en cours de traitement ne peut pas être renvoyé avant 10 minutes


@lru_cache
def _ai_client() -> RodiumClient:
    return RodiumClient(get_settings())


def get_ai() -> AIClient:
    return _ai_client()


class AssistantRequest(BaseModel):
    question: str = Field(min_length=2, max_length=500)


class ChatTurn(BaseModel):
    role: str = Field(pattern="^(user|assistant)$")
    text: str = Field(max_length=2000)


class ChatRequest(BaseModel):
    question: str = Field(min_length=2, max_length=500)
    history: list[ChatTurn] = Field(default_factory=list, max_length=12)
    courseName: str | None = Field(default=None, max_length=120)
    language: str = Field(default="fr", pattern="^(fr|en)$")


class ChatReply(BaseModel):
    text: str


class GradeRequest(BaseModel):
    notionId: str = Field(min_length=1, max_length=64)
    answer: str = Field(min_length=1, max_length=1500)


class GradeReply(BaseModel):
    correct: bool
    feedback: str


class RephraseRequest(BaseModel):
    questionIds: list[str] = Field(min_length=1, max_length=12)


class RephraseReply(BaseModel):
    texts: dict[str, str]


class AssistantReply(BaseModel):
    text: str
    source: str | None = None


app = FastAPI(title="PlugStudy API", version="0.1.0", docs_url=None, redoc_url=None)
BOOTED_AT = time.time()
app.include_router(admin_router)
app.include_router(admin_auth_router)


@app.on_event("startup")
def _recover_interrupted_courses() -> None:
    """Les cours coupés par un redémarrage sont marqués en échec (voir app/recovery.py)."""
    settings = get_settings()
    if not settings.firebase_credentials_json and not settings.firebase_project_id:
        return  # pas de Firebase configuré (développement) : rien à reprendre

    def run() -> None:
        try:
            recover_in_background(get_store(settings), BOOTED_AT)
        except Exception:  # noqa: BLE001
            logging.getLogger("plugstudy.recovery").exception("reprise après redémarrage impossible")

    threading.Thread(target=run, daemon=True).start()

_settings = get_settings()
app.add_middleware(
    CORSMiddleware,
    allow_origins=_settings.origins,
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
    max_age=600,
)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


def _valid_course_id(course_id: str) -> str:
    if not COURSE_ID.match(course_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Cours introuvable.")
    return course_id


PROCESSING_TIMEOUT_SECONDS = 600  # au-delà, une préparation est considérée comme interrompue (comme côté frontend)
_slots_lock = threading.Lock()
_active_jobs = 0


def _reserve_slot(maximum: int) -> bool:
    """Réserve une place de préparation (au plus `maximum` cours en même temps sur ce serveur)."""
    global _active_jobs
    with _slots_lock:
        if maximum > 0 and _active_jobs >= maximum:
            return False
        _active_jobs += 1
        return True


def _release_slot() -> None:
    global _active_jobs
    with _slots_lock:
        _active_jobs = max(0, _active_jobs - 1)


def _run_course(*args) -> None:
    try:
        process_course(*args)
    finally:
        _release_slot()


def _quota_message() -> str:
    return "Tu as atteint ta limite d'IA pour aujourd'hui. Réessaie demain."


@app.post("/courses/{course_id}/process", status_code=status.HTTP_202_ACCEPTED)
async def process(
    course_id: str,
    background: BackgroundTasks,
    file: UploadFile = File(...),
    language: str = Form("fr"),
    uid: str = Depends(current_uid),
    store: Store = Depends(get_store),
    ai: AIClient = Depends(get_ai),
    settings: Settings = Depends(get_settings),
) -> dict[str, str]:
    course_id = _valid_course_id(course_id)
    course = store.get(course_path(uid, course_id))
    if course is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Cours introuvable.")
    if course.get("status") == "ready":
        raise HTTPException(status.HTTP_409_CONFLICT, "Ce cours est déjà prêt.")
    started = course.get("processingStartedAt")
    if course.get("status") == "preparing" and isinstance(started, (int, float)) and time.time() - started < PROCESSING_LOCK_SECONDS:
        raise HTTPException(status.HTTP_409_CONFLICT, "Ce cours est déjà en préparation.")

    try:
        check_quota(store, settings, uid)
    except QuotaExceeded:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, _quota_message()) from None
    if not _reserve_slot(settings.max_concurrent_processing):
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Beaucoup de cours sont en préparation. Réessaie dans quelques minutes.")

    filename = (file.filename or "").strip()
    if extension_of(filename) not in ALLOWED_EXTENSIONS:
        _release_slot()
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, "Format non pris en charge. Choisis un PDF, DOCX, PPTX, TXT ou une photo (JPG, PNG, WEBP).")
    try:
        data = await file.read(settings.max_upload_bytes + 1)
    except Exception:
        _release_slot()
        raise
    if not data:
        _release_slot()
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Le fichier est vide.")
    if len(data) > settings.max_upload_bytes:
        _release_slot()
        raise HTTPException(413, f"Le fichier dépasse {settings.max_upload_mb} Mo.")

    store.set(course_path(uid, course_id), {"processingStartedAt": time.time()}, merge=True)
    background.add_task(_run_course, store, ai, settings, uid, course_id, filename, data, "en" if language == "en" else "fr")
    return {"status": "processing"}


@app.post("/courses/{course_id}/assistant", response_model=AssistantReply)
def assistant(
    course_id: str,
    body: AssistantRequest,
    uid: str = Depends(current_uid),
    store: Store = Depends(get_store),
    ai: AIClient = Depends(get_ai),
    settings: Settings = Depends(get_settings),
) -> AssistantReply:
    course_id = _valid_course_id(course_id)
    course = store.get(course_path(uid, course_id))
    if course is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Cours introuvable.")
    if course.get("status") != "ready":
        raise HTTPException(status.HTTP_409_CONFLICT, "Ce cours n'est pas encore prêt.")
    ai = MeteredAI(ai, store, settings, uid)
    name = str(course.get("name") or "Cours")
    chunks = store.list(course_path(uid, course_id, "chunks"))
    question = body.question.strip()

    passages: list[dict] = []
    try:
        if any(chunk.get("embedding") for chunk in chunks):
            query = ai.embed([question])[0]
            passages = top_by_embedding(query, chunks)
        if not passages:
            passages = top_by_words(question, chunks)
        if not passages:
            return AssistantReply(text=not_found_message(name, "en" if course.get("language") == "en" else "fr"))
        language = "en" if course.get("language") == "en" else "fr"
        reply = answer_question(ai, question, passages, name, language)
    except QuotaExceeded:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, _quota_message()) from None
    except AIError:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "L'assistant est momentanément indisponible.") from None
    return AssistantReply(**reply)


@app.post("/chat", response_model=ChatReply)
def chat(
    body: ChatRequest,
    uid: str = Depends(current_uid),
    store: Store = Depends(get_store),
    ai: AIClient = Depends(get_ai),
    settings: Settings = Depends(get_settings),
) -> ChatReply:
    """Chatbot général de l'application : répond avec les connaissances du modèle (pas limité à un cours)."""
    ai = MeteredAI(ai, store, settings, uid)
    try:
        text = chat_answer(ai, body.question.strip(), [turn.model_dump() for turn in body.history], body.courseName, body.language)
    except QuotaExceeded:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, _quota_message()) from None
    except AIError:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "L'assistant est momentanément indisponible.") from None
    return ChatReply(text=text)


@app.post("/courses/{course_id}/grade", response_model=GradeReply)
def grade(
    course_id: str,
    body: GradeRequest,
    uid: str = Depends(current_uid),
    store: Store = Depends(get_store),
    ai: AIClient = Depends(get_ai),
    settings: Settings = Depends(get_settings),
) -> GradeReply:
    """Corrige la réponse écrite d'un étudiant à une notion (comparée au passage du cours)."""
    course_id = _valid_course_id(course_id)
    course = store.get(course_path(uid, course_id))
    if course is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Cours introuvable.")
    if not COURSE_ID.match(body.notionId):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Notion introuvable.")
    notion = store.get(course_path(uid, course_id, "notions", body.notionId))
    if notion is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Notion introuvable.")
    ai = MeteredAI(ai, store, settings, uid)
    try:
        reply = grade_written_answer(ai, notion, body.answer, "en" if course.get("language") == "en" else "fr")
    except QuotaExceeded:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, _quota_message()) from None
    except AIError:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "La correction est momentanément indisponible.") from None
    return GradeReply(**reply)


@app.post("/courses/{course_id}/rephrase", response_model=RephraseReply)
def rephrase(
    course_id: str,
    body: RephraseRequest,
    uid: str = Depends(current_uid),
    store: Store = Depends(get_store),
    ai: AIClient = Depends(get_ai),
    settings: Settings = Depends(get_settings),
) -> RephraseReply:
    """Reformule des questions du quiz (nouvelle tentative) : mêmes réponses, autres mots."""
    course_id = _valid_course_id(course_id)
    course = store.get(course_path(uid, course_id))
    if course is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Cours introuvable.")
    questions: list[dict] = []
    for question_id in dict.fromkeys(body.questionIds):
        if not COURSE_ID.match(question_id):
            continue
        question = store.get(course_path(uid, course_id, "questions", question_id))
        if question and isinstance(question.get("text"), str):
            questions.append({"id": question_id, "text": question["text"]})
    if not questions:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Questions introuvables.")
    ai = MeteredAI(ai, store, settings, uid)
    try:
        texts = rephrase_questions(ai, questions, "en" if course.get("language") == "en" else "fr")
    except QuotaExceeded:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, _quota_message()) from None
    except AIError:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "La reformulation est momentanément indisponible.") from None
    return RephraseReply(texts=texts)


class RemindersReply(BaseModel):
    checked: int
    sent: int
    skipped: int
    failed: int


@app.post("/reminders/run", response_model=RemindersReply)
def reminders_run(
    x_cron_secret: str = Header(default=""),
    store: Store = Depends(get_store),
    mailer: Mailer = Depends(get_mailer),
    settings: Settings = Depends(get_settings),
) -> RemindersReply:
    """Envoie les rappels de révision dus (appelé chaque heure par un cron externe, avec le secret partagé)."""
    if not settings.cron_secret or not settings.mail_configured:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Introuvable.")
    if not hmac.compare_digest(x_cron_secret.encode(), settings.cron_secret.encode()):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Secret invalide.")
    return RemindersReply(**run_reminders(store, mailer, settings))


@app.delete("/courses/{course_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_course(course_id: str, uid: str = Depends(current_uid), store: Store = Depends(get_store)) -> None:
    """Supprime un cours de l'étudiant : le cours, ses notions, quiz, messages, son planning et ses résultats de quiz."""
    course_id = _valid_course_id(course_id)
    course = store.get(course_path(uid, course_id))
    if course is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Cours introuvable.")
    started = course.get("processingStartedAt")
    recent = isinstance(started, (int, float)) and time.time() - started < PROCESSING_TIMEOUT_SECONDS
    if course.get("status") == "preparing" and recent:
        raise HTTPException(status.HTTP_409_CONFLICT, "Ce cours est en préparation. Réessaie dans un instant.")
    try:
        store.delete_course(uid, course_id)
    except Exception:  # noqa: BLE001
        logging.getLogger("plugstudy.course").exception("suppression du cours impossible")
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "La suppression est momentanément indisponible.") from None


@app.delete("/account", status_code=status.HTTP_204_NO_CONTENT)
def delete_account(uid: str = Depends(current_uid), store: Store = Depends(get_store)) -> None:
    """Supprime définitivement le compte de l'étudiant connecté : ses cours, notions, quiz, planning, profil et son accès."""
    try:
        store.delete_user(uid)
    except Exception:  # noqa: BLE001
        logging.getLogger("plugstudy.account").exception("suppression du compte impossible")
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "La suppression est momentanément indisponible.") from None

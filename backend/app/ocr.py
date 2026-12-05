"""Lecture des cours en images : photos, captures d'écran et PDF scannés.

Le texte est lu par un modèle d'IA capable de voir les images (même API que le reste, `AIClient.transcribe`), page par
page. Les images sont réduites avant l'envoi (taille et poids) et ne sont jamais gardées : elles sont lues en mémoire puis
oubliées, comme tout fichier de cours.
"""

from __future__ import annotations

import io
import logging
from concurrent.futures import ThreadPoolExecutor
from typing import Any

from app.ai import AIClient, AIError
from app.config import Settings
from app.extract import Document, Page, UnsupportedFile, looks_like_heading

logger = logging.getLogger(__name__)

IMAGE_EXTENSIONS = {"jpg", "jpeg", "png", "webp"}
UNREADABLE_MARK = "[ILLISIBLE]"


def prepare_image(data: bytes, max_px: int = 1800) -> bytes:
    """Image réduite (côté le plus long : `max_px`) et recompressée en JPEG : moins de jetons, envoi plus rapide."""
    from PIL import Image, ImageOps

    try:
        with Image.open(io.BytesIO(data)) as source:
            image = ImageOps.exif_transpose(source)  # une photo de téléphone tournée est remise à l'endroit
            image.load()
            if image.mode in ("RGBA", "LA", "P"):
                background = Image.new("RGB", image.size, "white")
                background.paste(image.convert("RGBA"), mask=image.convert("RGBA").split()[-1])
                image = background
            else:
                image = image.convert("RGB")
            image.thumbnail((max_px, max_px))
            out = io.BytesIO()
            image.save(out, "JPEG", quality=85)
            return out.getvalue()
    except Exception as error:
        raise UnsupportedFile("image") from error


def _largest_pdf_image(page: Any) -> bytes | None:
    """L'image la plus lourde d'une page de PDF scanné (la photo de la page), ou None."""
    try:
        images = list(page.images)
    except Exception:  # noqa: BLE001 - filtre d'image non pris en charge
        return None
    best: bytes | None = None
    for image in images:
        try:
            data = image.data
        except Exception:  # noqa: BLE001
            continue
        if best is None or len(data) > len(best):
            best = data
    return best


def _read(ai: AIClient, number: int, image: bytes, language: str, max_px: int) -> Page | None:
    """Texte d'une image sous forme de page ; None si l'IA n'y voit rien d'exploitable."""
    try:
        text = ai.transcribe(prepare_image(image, max_px), language).strip()
    except UnsupportedFile:
        return None
    if not text or UNREADABLE_MARK in text:
        return None
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    return Page(number, text, [line for line in lines if looks_like_heading(line)])


def _read_all(ai: AIClient, images: list[tuple[int, bytes]], language: str, settings: Settings) -> dict[int, Page]:
    results: dict[int, Page] = {}
    with ThreadPoolExecutor(max_workers=max(1, settings.ocr_workers)) as pool:
        jobs = {number: pool.submit(_read, ai, number, image, language, settings.ocr_image_max_px) for number, image in images}
        for number, job in jobs.items():
            try:
                page = job.result()
            except AIError:
                raise
            if page is not None:
                results[number] = page
    return results


def document_from_image(ai: AIClient, data: bytes, language: str, settings: Settings) -> Document:
    """Une photo ou une capture d'écran devient un cours d'une page."""
    page = _read_all(ai, [(1, data)], language, settings).get(1)
    return Document([page] if page else [], "p.")


def read_scanned_pages(ai: AIClient, pdf: bytes, doc: Document, language: str, settings: Settings) -> Document:
    """Complète un PDF dont des pages n'ont pas de texte (scan, photos mises en PDF) en lisant leur image.
    Les pages qui ont déjà du texte sont gardées telles quelles ; au plus `ocr_max_pages` pages sont lues."""
    from pypdf import PdfReader

    try:
        reader = PdfReader(io.BytesIO(pdf))
        if reader.is_encrypted:
            reader.decrypt("")
        pages = list(reader.pages)
    except Exception as error:  # noqa: BLE001
        raise UnsupportedFile("pdf") from error
    empty = [page.number for page in doc.pages if len(page.text.strip()) < 20][: settings.ocr_max_pages]
    images: list[tuple[int, bytes]] = []
    for number in empty:
        if number - 1 >= len(pages):
            continue
        picture = _largest_pdf_image(pages[number - 1])
        if picture:
            images.append((number, picture))
    if not images:
        return doc
    read = _read_all(ai, images, language, settings)
    merged = [read.get(page.number, page) for page in doc.pages]
    return Document(merged, doc.page_label)

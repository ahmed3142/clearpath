"""Opens an uploaded PDF or photo as pages: one image each, and the words with their positions.

The type is read from the file's content, never from its name. Words come from the PDF's own
text when it has any, else from Tesseract. Every position is in pixels of the page image.
"""

import ctypes
import io
import threading
from dataclasses import dataclass
from typing import Literal

import pypdfium2 as pdfium
import pypdfium2.raw as pdfium_raw
from PIL import Image, ImageOps

from app.errors import InputError
from app.extract.ocr import read_words, straighten
from app.extract.words import Word

MAX_BYTES = 10 * 1024 * 1024
MAX_PAGES = 10
MAX_PIXELS = 50_000_000
MAX_CHARS_PER_PAGE = 20_000
# A4 at about 170 dpi: what the readers see and the website shows.
PAGE_EDGE = 2000
# A4 at 300 dpi, which is what Tesseract is tuned for.
OCR_EDGE = 3500
# A scan can carry a short digital stamp or footer. Fewer words than this is not a text layer.
MIN_TEXT_WORDS = 12
# The share of letters a font may fail to map before its text is worthless.
MAX_UNREADABLE = 0.1
JPEG_QUALITY = 85

PDF_MARK = b"%PDF-"
PNG_MARK = b"\x89PNG\r\n\x1a\n"
JPEG_MARK = b"\xff\xd8\xff"

# PDFium is not thread-safe, and the API answers requests in several threads.
_pdfium_lock = threading.Lock()

TextSource = Literal["pdf", "ocr"]


@dataclass(frozen=True, slots=True)
class Page:
    number: int
    width: int
    height: int
    image: bytes  # JPEG
    words: tuple[Word, ...]
    text_source: TextSource


@dataclass(frozen=True, slots=True)
class Document:
    pages: tuple[Page, ...]


def load(content: bytes, filename: str = "") -> Document:
    """The document's pages, or an InputError that says what is wrong with the file."""
    name = f"“{filename}”" if filename else "The file"
    if not content:
        raise InputError(f"{name} is empty.")
    if len(content) > MAX_BYTES:
        raise InputError(f"{name} is larger than {MAX_BYTES // 1024**2} MB.")
    if PDF_MARK in content[:1024]:  # the PDF standard lets a few stray bytes come first
        return _load_pdf(content, name)
    if content.startswith((PNG_MARK, JPEG_MARK)):
        return Document((_load_photo(content, name),))
    raise InputError(f"{name} is not a PDF, PNG or JPEG. Upload one of those.")


def _load_photo(content: bytes, name: str) -> Page:
    try:
        with Image.open(io.BytesIO(content), formats=["PNG", "JPEG"]) as image:
            if image.width * image.height > MAX_PIXELS:
                raise InputError(_too_many_pixels(name))
            image.draft("RGB", (OCR_EDGE, OCR_EDGE))  # lets a big JPEG decode at a lower size
            upright = ImageOps.exif_transpose(image)
            picture = _on_white(upright)
    except InputError:
        raise
    except Image.DecompressionBombError as error:
        raise InputError(_too_many_pixels(name)) from error
    except (OSError, SyntaxError, ValueError) as error:
        raise InputError(f"{name} is damaged and cannot be opened.") from error
    return _page_from_picture(1, picture)


def _too_many_pixels(name: str) -> str:
    return f"{name} is larger than {MAX_PIXELS // 10**6} megapixels."


def _on_white(image: Image.Image) -> Image.Image:
    """RGB, with any see-through parts shown on white as a viewer would."""
    if image.mode in ("RGBA", "LA", "PA") or "transparency" in image.info:
        layer = image.convert("RGBA")
        return Image.alpha_composite(Image.new("RGBA", layer.size, "white"), layer).convert("RGB")
    return image.convert("RGB")


def _page_from_picture(number: int, picture: Image.Image) -> Page:
    """A page with no text of its own: straighten it, then read it with Tesseract."""
    large = straighten(_fit(picture, OCR_EDGE))
    shown = _fit(large, PAGE_EDGE)
    scale = shown.width / large.width
    words = tuple(word.scaled(scale) for word in read_words(large))
    return _page(number, shown, words, "ocr")


def _page(number: int, shown: Image.Image, words: tuple[Word, ...], source: TextSource) -> Page:
    out = io.BytesIO()
    shown.save(out, "JPEG", quality=JPEG_QUALITY)
    return Page(number, shown.width, shown.height, out.getvalue(), words, source)


def _fit(image: Image.Image, edge: int) -> Image.Image:
    """Shrinks the longer side to `edge`. Never enlarges: that adds no detail."""
    scale = edge / max(image.size)
    if scale >= 1:
        return image
    size = (max(1, round(image.width * scale)), max(1, round(image.height * scale)))
    return image.resize(size, Image.Resampling.LANCZOS)


def _load_pdf(content: bytes, name: str) -> Document:
    pages: list[Page | Image.Image] = []
    with _pdfium_lock:
        try:
            pdf = pdfium.PdfDocument(content)
        except pdfium.PdfiumError as error:
            # PDFium can repeat the error of an earlier file, so look for the lock as well.
            if error.err_code == pdfium_raw.FPDF_ERR_PASSWORD and b"/Encrypt" in content:
                message = f"{name} is locked with a password. Save a copy without one."
                raise InputError(message) from error
            raise InputError(f"{name} is damaged and cannot be opened.") from error
        try:
            if len(pdf) == 0:
                raise InputError(f"{name} has no pages.")
            if len(pdf) > MAX_PAGES:
                message = f"{name} has {len(pdf)} pages. The limit is {MAX_PAGES}."
                raise InputError(message)
            pages = [_pdf_page(pdf, index, name) for index in range(len(pdf))]
        except pdfium.PdfiumError as error:
            raise InputError(f"{name} has a page that cannot be opened.") from error
        finally:
            pdf.close()
    # Tesseract is slow, so it runs after the lock is released.
    return Document(
        tuple(
            page if isinstance(page, Page) else _page_from_picture(number, page)
            for number, page in enumerate(pages, start=1)
        )
    )


def _pdf_page(pdf: pdfium.PdfDocument, index: int, name: str) -> Page | Image.Image:
    """The finished page when it has its own text, else its picture for Tesseract."""
    page = pdf[index]
    longest = max(page.get_size())
    if longest <= 0:
        raise InputError(f"{name} has a page with no size.")
    shown = page.render(scale=PAGE_EDGE / longest).to_pil().convert("RGB")
    words = _text_words(page, shown.size, name)
    if words is not None:
        return _page(index + 1, shown, words, "pdf")
    return page.render(scale=OCR_EDGE / longest).to_pil().convert("RGB")


def _text_words(page: pdfium.PdfPage, size: tuple[int, int], name: str) -> tuple[Word, ...] | None:
    """The page's own words, or None when it has too few or its fonts cannot be read."""
    text = page.get_textpage()
    count = text.count_chars()
    if count > MAX_CHARS_PER_PAGE:
        raise InputError(f"{name} has a page with too much text to be an invoice.")
    words: list[Word] = []
    current: Word | None = None
    unreadable = 0
    for index in range(count):
        code = pdfium_raw.FPDFText_GetUnicode(text, index)
        char = chr(code)
        if char.isspace() or code < 32:
            current = None
            continue
        unreadable += _is_unreadable(code)
        letter = _letter(page, text, index, char, size)
        if current is not None and current.runs_into(letter):
            current = words[-1] = current.joined(letter)
        else:
            words.append(letter)
            current = letter
    letters = sum(len(word.text) for word in words)
    if len(words) < MIN_TEXT_WORDS or unreadable > letters * MAX_UNREADABLE:
        return None
    return tuple(words)


def _is_unreadable(code: int) -> bool:
    """Placeholders PDFium gives for a letter its font does not map to text."""
    return code in (0xFFFD, 0xFFFE, 0xFFFF) or 0xE000 <= code <= 0xF8FF


def _letter(
    page: pdfium.PdfPage, text: pdfium.PdfTextPage, index: int, char: str, size: tuple[int, int]
) -> Word:
    """One letter's box in pixels, after the page's own rotation and crop."""
    left, bottom, right, top = text.get_charbox(index, loose=True)
    fine = 16  # PDFium answers in whole pixels; ask on a finer grid
    corners = []
    for x, y in ((left, top), (right, bottom)):
        across, down = ctypes.c_int(), ctypes.c_int()
        pdfium_raw.FPDF_PageToDevice(
            page, 0, 0, size[0] * fine, size[1] * fine, 0, x, y, across, down
        )
        corners.append((across.value / fine, down.value / fine))
    (x1, y1), (x2, y2) = corners
    return Word(char, min(x1, x2), min(y1, y2), abs(x2 - x1), abs(y2 - y1))

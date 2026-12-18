"""Opens an uploaded PDF or photo as pages: one image each, and the words with their positions.

The type is read from the file's content, never from its name. Words come from the PDF's own
text when it has any, else from Tesseract. Every position is in pixels of the page image.

This runs in a process of its own (worker.py): PDFium is not thread-safe and cannot be stopped.
One page is worked on at a time, so ten scanned pages need little more memory than one.
"""

import ctypes
import io
import math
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
# The largest phone photos, and A4 scanned at 600 dpi. A JPEG is made smaller while it is opened;
# a PNG is opened at its full size, and twice over when it has see-through parts.
MAX_PIXELS = {"JPEG": 50_000_000, "PNG": 36_000_000, "see-through PNG": 24_000_000}
MAX_CHARS_PER_PAGE = 20_000
MAX_WORDS_PER_PAGE = 4_000  # an A4 page of small print has about 1,500
# A4 at about 170 dpi: what the readers see and the website shows.
PAGE_EDGE = 2000
# A4 at 300 dpi, which is what Tesseract is tuned for.
OCR_EDGE = 3500
# How square a page may be and still get the whole edge: past A4 and Letter it is made smaller.
MAX_SQUARE = 0.8
# A strip or a dot, in pixels. There are no words to read on it.
MIN_EDGE = 40
# A scan can carry a short digital stamp or footer. Fewer words than this is not a text layer.
MIN_TEXT_WORDS = 12
# The share of letters a font may fail to map before its text is worthless.
MAX_UNREADABLE = 0.1
JPEG_QUALITY = 85

PDF_MARK = b"%PDF-"
PNG_MARK = b"\x89PNG\r\n\x1a\n"
JPEG_MARK = b"\xff\xd8\xff"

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


def shown_name(filename: str) -> str:
    return f"“{filename}”" if filename else "The file"


def load(content: bytes, filename: str = "") -> Document:
    """The document's pages, or an InputError that says what is wrong with the file."""
    name = shown_name(filename)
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
            kind = _kind(image)
            if image.width * image.height > MAX_PIXELS[kind]:
                raise InputError(_too_many_pixels(name, kind))
            image.draft("RGB", (OCR_EDGE, OCR_EDGE))  # lets a big JPEG open at a lower size
            ImageOps.exif_transpose(image, in_place=True)
            picture = _small_on_white(image)
    except InputError:
        raise
    except Image.DecompressionBombError as error:
        raise InputError(_too_many_pixels(name, "JPEG")) from error
    except (OSError, SyntaxError, ValueError) as error:
        raise InputError(f"{name} is damaged and cannot be opened.") from error
    return _page_from_picture(1, picture, name)


def _kind(image: Image.Image) -> str:
    if image.format != "PNG":
        return "JPEG"  # some phones' JPEGs call themselves MPO
    return "see-through PNG" if _is_see_through(image) else "PNG"


def _is_see_through(image: Image.Image) -> bool:
    return image.mode in ("RGBA", "LA", "PA") or "transparency" in image.info


def _too_many_pixels(name: str, kind: str) -> str:
    limit = MAX_PIXELS[kind] // 10**6
    return f"{name} is larger than {limit} megapixels. Upload a smaller copy, such as a JPEG."


def _small_on_white(image: Image.Image) -> Image.Image:
    """RGB, with any see-through parts shown on white as a viewer would. Shrunk first."""
    see_through = _is_see_through(image)
    mode = "RGBA" if see_through else "RGB"
    small = _fit(image if image.mode == mode else image.convert(mode), OCR_EDGE)
    if see_through:
        small = Image.alpha_composite(Image.new("RGBA", small.size, "white"), small)
    return small.convert("RGB")


def _page_from_picture(number: int, picture: Image.Image, name: str) -> Page:
    """A page with no text of its own: straighten it, then read it with Tesseract."""
    if min(picture.size) < MIN_EDGE:
        raise InputError(f"{name} has a page too small or too narrow to read.")
    large = straighten(picture)
    shown = _fit(large, PAGE_EDGE)
    scale = shown.width / large.width
    words = tuple(word.scaled(scale) for word in read_words(large))
    return _page(number, shown, words, "ocr")


def _page(number: int, shown: Image.Image, words: tuple[Word, ...], source: TextSource) -> Page:
    out = io.BytesIO()
    shown.save(out, "JPEG", quality=JPEG_QUALITY)
    return Page(number, shown.width, shown.height, out.getvalue(), words, source)


def _fit(image: Image.Image, edge: int) -> Image.Image:
    """Shrinks a picture to `edge`. Never enlarges: that adds no detail."""
    scale = _scale(image.size, edge)
    if scale >= 1:
        return image
    size = (max(1, round(image.width * scale)), max(1, round(image.height * scale)))
    return image.resize(size, Image.Resampling.LANCZOS)


def _scale(size: tuple[float, float], edge: int) -> float:
    """What makes the longer side `edge`, or less for a page much squarer than paper is."""
    width, height = size
    return min(edge / max(size), edge * math.sqrt(MAX_SQUARE / (width * height)))


def _load_pdf(content: bytes, name: str) -> Document:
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
            raise InputError(f"{name} has {len(pdf)} pages. The limit is {MAX_PAGES}.")
        return Document(tuple(_pdf_page(pdf, index, name) for index in range(len(pdf))))
    except pdfium.PdfiumError as error:
        raise InputError(f"{name} has a page that cannot be opened.") from error
    finally:
        pdf.close()


def _pdf_page(pdf: pdfium.PdfDocument, index: int, name: str) -> Page:
    page = pdf[index]
    size = page.get_size()
    if min(size) <= 0:
        raise InputError(f"{name} has a page with no size.")
    scale = _scale(size, PAGE_EDGE)
    width, height = (math.ceil(side * scale) for side in size)
    words = _text_words(page, (width, height), name)
    if words is None:
        large = page.render(scale=_scale(size, OCR_EDGE)).to_pil().convert("RGB")
        return _page_from_picture(index + 1, large, name)
    shown = page.render(scale=scale).to_pil().convert("RGB")
    return _page(index + 1, shown, words, "pdf")


def _text_words(page: pdfium.PdfPage, size: tuple[int, int], name: str) -> tuple[Word, ...] | None:
    """The page's own words, or None when it has too few or its fonts cannot be read."""
    text = page.get_textpage()
    count = text.count_chars()
    if count > MAX_CHARS_PER_PAGE:
        raise InputError(_too_much_text(name))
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
    if len(words) > MAX_WORDS_PER_PAGE:
        raise InputError(_too_much_text(name))
    letters = sum(len(word.text) for word in words)
    if len(words) < MIN_TEXT_WORDS or unreadable > letters * MAX_UNREADABLE:
        return None
    return tuple(words)


def _too_much_text(name: str) -> str:
    return f"{name} has a page with too much text to be an invoice."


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

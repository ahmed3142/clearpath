"""Opening uploads: what is accepted, what is refused, and where the words end up."""

import io

import pypdf
import pytest
from PIL import Image

from app.errors import InputError
from app.extract import document
from app.extract.document import load
from app.extract.words import Word
from tests.extract_sample import A4, encoded, invoice, pdf, picture

WORDS = [(40, 100 + 12 * row, f"word{row} and more") for row in range(6)]


@pytest.fixture
def no_ocr(monkeypatch):
    """Stands in for Tesseract: one word, 100 pixels in from the top left of the large page."""
    sizes = []

    def read(image):
        sizes.append(image.size)
        return [Word("SEEN", 100, 100, 200, 50)]

    monkeypatch.setattr(document, "read_words", read)
    return sizes


def find(page, text):
    return next(word for word in page.words if word.text == text)


def test_a_pdf_gives_its_own_words_where_they_are_printed():
    (page,) = load(invoice()).pages

    assert page.text_source == "pdf"
    assert max(page.width, page.height) == 2000
    assert Image.open(io.BytesIO(page.image)).size == (page.width, page.height)
    word = find(page, "ROUTER")
    scale = page.width / A4[0]
    assert 70 * scale < word.x < 290 * scale
    assert word.y < 204 * scale < word.bottom  # the first line's baseline


def test_a_turned_pdf_page_gives_positions_on_the_turned_page():
    (page,) = load(pdf([WORDS], turned=True)).pages

    assert page.width > page.height
    word = find(page, "word0")
    scale = page.width / A4[1]
    assert word.x == pytest.approx(40 * scale, abs=3)
    assert word.y < 100 * scale < word.bottom


def test_a_pdf_without_text_is_read_by_ocr(no_ocr):
    (page,) = load(pdf([[(40, 60, "Received 3")]])).pages

    assert page.text_source == "ocr"
    assert max(no_ocr[0]) == 3500
    (word,) = page.words
    assert (word.x, word.w) == pytest.approx((100 * 2000 / 3500, 200 * 2000 / 3500), abs=0.1)


def test_a_pdf_whose_font_gives_no_letters_is_read_by_ocr(no_ocr, monkeypatch):
    monkeypatch.setattr(document, "_is_unreadable", lambda code: True)

    assert load(invoice()).pages[0].text_source == "ocr"


def test_placeholders_for_unknown_letters_are_known():
    assert document._is_unreadable(0xFFFD)
    assert document._is_unreadable(0xE001)
    assert not document._is_unreadable(ord("A"))


def test_photos_are_turned_upright_and_shrunk(no_ocr):
    sideways = Image.new("RGB", (3000, 2000), "white")
    exif = Image.Exif()
    exif[0x0112] = 6  # the camera was held upright
    (page,) = load(encoded(sideways, exif=exif)).pages

    assert (page.width, page.height) == (1333, 2000)
    assert page.text_source == "ocr"


def test_see_through_parts_of_a_png_are_white(no_ocr):
    (page,) = load(encoded(Image.new("RGBA", (300, 300), (0, 0, 0, 0)), "PNG")).pages

    assert Image.open(io.BytesIO(page.image)).getpixel((150, 150)) == (255, 255, 255)
    assert (page.width, page.height) == (300, 300)  # never enlarged


def test_the_name_does_not_decide_the_type():
    assert load(invoice(), "photo.jpg").pages[0].text_source == "pdf"
    with pytest.raises(InputError, match=r"“invoice.pdf” is not a PDF, PNG or JPEG"):
        load(b"PK\x03\x04 a zip file", "invoice.pdf")


def locked() -> bytes:
    writer = pypdf.PdfWriter(clone_from=io.BytesIO(invoice()))
    writer.encrypt("secret", algorithm="RC4-128")
    out = io.BytesIO()
    writer.write(out)
    return out.getvalue()


@pytest.mark.parametrize(
    ("content", "message"),
    [
        (b"", "The file is empty"),
        (b"%PDF-1.4 and then nothing", "damaged"),
        (b"\x89PNG\r\n\x1a\n and then nothing", "damaged"),
        (encoded(picture(invoice(), dpi=60))[:2000], "damaged"),
        (locked(), "locked with a password"),
        (pdf([WORDS] * 11), "has 11 pages. The limit is 10"),
        (pdf([]), "damaged"),
    ],
)
def test_files_that_cannot_be_read_say_why(content, message):
    with pytest.raises(InputError, match=message):
        load(content)


def test_large_files_and_pictures_are_refused(monkeypatch):
    monkeypatch.setattr(document, "MAX_BYTES", 1024**2)
    with pytest.raises(InputError, match="larger than 1 MB"):
        load(b"%PDF-" + b"0" * 1024**2)

    monkeypatch.setattr(document, "MAX_PIXELS", 2_000_000)
    with pytest.raises(InputError, match="larger than 2 megapixels"):
        load(encoded(Image.new("L", (2000, 1001)), "PNG"))

    monkeypatch.setattr(Image, "MAX_IMAGE_PIXELS", 1000)
    with pytest.raises(InputError, match="larger than 2 megapixels"):
        load(encoded(Image.new("L", (100, 100)), "PNG"))


def test_a_page_packed_with_text_is_refused(monkeypatch):
    monkeypatch.setattr(document, "MAX_CHARS_PER_PAGE", 50)
    with pytest.raises(InputError, match="too much text"):
        load(invoice())


def test_a_broken_page_is_refused(monkeypatch):
    def broken(*_):
        raise document.pdfium.PdfiumError("Failed to load page.")

    monkeypatch.setattr(document, "_pdf_page", broken)
    with pytest.raises(InputError, match="a page that cannot be opened"):
        load(invoice())


def test_a_page_with_no_size_is_refused(monkeypatch):
    monkeypatch.setattr(document.pdfium.PdfPage, "get_size", lambda _: (0, 0))
    with pytest.raises(InputError, match="a page with no size"):
        load(invoice())


def test_a_pdf_with_no_pages_is_refused(monkeypatch):
    monkeypatch.setattr(document.pdfium.PdfDocument, "__len__", lambda _: 0)
    with pytest.raises(InputError, match="has no pages"):
        load(invoice())

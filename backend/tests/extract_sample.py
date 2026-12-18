"""Small invoices drawn as PDFs, and the same pages as photos, for the extraction tests.

The seller, the buyer and every number are made up.
"""

import io
import zlib

import pypdfium2 as pdfium
from PIL import Image

from app.extract.document import Document, Page
from app.extract.words import Word

A4 = (595, 842)
# Column positions in points. Numbers are right-aligned at their position.
COLUMNS = (40, 70, 290, 330, 400, 470, 500)
WIDTHS = {"i": 0.222, "l": 0.222, " ": 0.278, ".": 0.278, ",": 0.278, ":": 0.278, "-": 0.333}

Text = tuple[float, float, str]  # x, distance from the top, text; size is 9 points

LINES = [
    ("1", ["WIFI6 AX3000 DUAL BAND ROUTER"], "500", "PCS", "18.50", "9,250.00", "CHINA"),
    (
        "2",
        ["TWS BT5.3 EARBUDS ENC", "W/ CHARGING CASE BLK/WHT"],
        "1,200",
        "PCS",
        "6.20",
        "7,440.00",
        "CHINA",
    ),
    ("3", ["LED BULB LIGHT 12W E27 A60"], "5,000", "PCS", "0.85", "4,250.00", "VIETNAM"),
]
TOTALS = [
    ("Total FOB Shenzhen", "20,940.00"),
    ("Freight", "1,150.00"),
    ("Insurance", "62.82"),
    ("Total CIF Chattogram", "22,152.82"),
]
INFO = [
    (40, 60, "COMMERCIAL INVOICE"),
    (40, 80, "Seller: Northlight Sample Trading Co. Ltd."),
    (40, 92, "Building 4, Example Road, Shenzhen, China"),
    (40, 116, "Invoice No.: NST-2026-0417"),
    (330, 116, "Date: 12 Nov 2026"),
    (40, 130, "Terms: FOB Shenzhen, China (Incoterms 2020)"),
    (330, 130, "Currency: USD"),
]


def width(text: str, size: float = 9) -> float:
    """Close enough to Helvetica's own widths to right-align a number."""
    return sum(WIDTHS.get(char, 0.556) for char in text) * size


def right(x: float, y: float, text: str) -> Text:
    return (x - width(text), y, text)


def table(lines=LINES, top: float = 170, header: bool = True) -> tuple[list[Text], float]:
    """The line items, and how far down the page they end."""
    no, text, qty, unit, price, value, origin = COLUMNS
    marks: list[Text] = []
    y = top
    if header:
        marks += [
            (no, y, "No."),
            (text, y, "Description of Goods"),
            right(qty + 25, y, "Qty"),
            (unit, y, "Unit"),
            right(price, y, "Unit Price"),
            right(value, y, "Amount"),
            (origin, y, "Origin"),
            right(price, y + 11, "(USD)"),
            right(value, y + 11, "(USD)"),
        ]
        y += 34
    for number, wording, quantity, pack, each, total, made_in in lines:
        marks += [
            (no, y, number),
            right(qty + 25, y, quantity),
            (unit, y, pack),
            right(price, y, each),
            right(value, y, total),
            (origin, y, made_in),
        ]
        for part in wording:
            marks.append((text, y, part))
            y += 11
        y += 11
    return marks, y


def totals(rows=TOTALS, top: float = 320) -> list[Text]:
    marks: list[Text] = []
    for index, (label, value) in enumerate(rows):
        y = top + 14 * index
        marks += [(290, y, label), right(COLUMNS[5], y, value)]
    return marks


def invoice(lines=LINES, sums=TOTALS, info=INFO, extra: tuple[Text, ...] = ()) -> bytes:
    marks, end = table(lines)
    return pdf([[*info, *marks, *totals(sums, end + 10), *extra]])


def pdf(
    pages: list[list[Text]], turned: bool = False, drawing: bytes = b"", size: tuple = A4
) -> bytes:
    """A minimal PDF with Helvetica text. "Turned" is how many programs store a wide page: an
    upright sheet, its text drawn sideways, and a note to viewers to turn it by 90 degrees."""
    rotate = 90 if turned else 0
    objects = ["", "", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"]
    kids = []
    for marks in pages:
        drawn = "".join(f"BT /F1 9 Tf {_place(*mark, turned)} Tj ET\n" for mark in marks)
        stream = zlib.compress(drawing + drawn.encode("latin-1")).decode("latin-1")
        objects.append(
            f"<< /Length {len(stream)} /Filter /FlateDecode >>\nstream\n{stream}\nendstream"
        )
        objects.append(
            f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {size[0]} {size[1]}] /Rotate {rotate} "
            f"/Resources << /Font << /F1 3 0 R >> >> /Contents {len(objects)} 0 R >>"
        )
        kids.append(f"{len(objects)} 0 R")
    objects[0] = "<< /Type /Catalog /Pages 2 0 R >>"
    objects[1] = f"<< /Type /Pages /Kids [{' '.join(kids)}] /Count {len(kids)} >>"
    out, offsets = "%PDF-1.4\n", []
    for number, body in enumerate(objects, start=1):
        offsets.append(len(out))
        out += f"{number} 0 obj\n{body}\nendobj\n"
    start = len(out)
    out += f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n"
    out += "".join(f"{offset:010} 00000 n \n" for offset in offsets)
    out += f"trailer << /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{start}\n%%EOF\n"
    return out.encode("latin-1")


def _place(x: float, y: float, text: str, turned: bool) -> str:
    matrix = f"0 1 -1 0 {y:.2f} {x:.2f}" if turned else f"1 0 0 1 {x:.2f} {A4[1] - y:.2f}"
    return f"{matrix} Tm ({_escape(text)})"


def _escape(text: str) -> str:
    return text.replace("\\", r"\\").replace("(", r"\(").replace(")", r"\)")


def picture(content: bytes, dpi: int = 300) -> Image.Image:
    """The first page of a PDF as a picture, as a scanner would give it."""
    return pdfium.PdfDocument(content)[0].render(scale=dpi / 72).to_pil().convert("RGB")


def encoded(image: Image.Image, kind: str = "JPEG", **options) -> bytes:
    out = io.BytesIO()
    image.save(out, kind, **options)
    return out.getvalue()


def page_of(words: list[tuple[str, float, float]], number: int = 1, source: str = "pdf") -> Page:
    """A page from words at (x, y), each 10 high and 6 wide a letter."""
    placed = tuple(Word(text, x, y, 6 * len(text), 10) for text, x, y in words)
    return Page(number, 1000, 1000, b"jpeg", placed, source)


def document_of(*pages: Page) -> Document:
    return Document(pages)

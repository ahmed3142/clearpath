"""Make the ten test invoices and their right answers in eval/documents/.

    uv run python -m tools.make_eval_documents

Clean documents are PDFs with a text layer. The scans and photos are SIMULATED: the same PDF is
drawn as an image, then tilted, blurred, shaded and compressed, with no text layer. They stand in
until the team prints the pages and scans or photographs them; eval/documents/README.md says how.
The effects are seeded by each document's name, so the same versions of the libraries give the
same files.
"""

import argparse
import io
import json
import zlib
from pathlib import Path

import numpy as np
import pypdfium2 as pdfium
from PIL import Image, ImageDraw, ImageFilter
from reportlab import rl_config
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen.canvas import Canvas

from tools.eval_invoices import INVOICES, Invoice, expected
from tools.eval_layouts import draw

DOCUMENTS = Path(__file__).parent.parent / "eval" / "documents"
SCAN_DPI = 170
# The photographed page, in pixels on its long side, before it is laid on the desk.
PAGE_PIXELS = 2300


def render(pdf: bytes, dpi: float) -> list[Image.Image]:
    with pdfium.PdfDocument(pdf) as document:
        return [page.render(scale=dpi / 72).to_pil().convert("RGB") for page in document]


def _clip(pixels: np.ndarray) -> Image.Image:
    return Image.fromarray(np.clip(pixels, 0, 255).astype(np.uint8))


def _jpeg(image: Image.Image, quality: int) -> bytes:
    buffer = io.BytesIO()
    image.save(buffer, "JPEG", quality=quality, optimize=True)
    return buffer.getvalue()


def scan(page: Image.Image, rng: np.random.Generator) -> Image.Image:
    """An office scanner: grey, slightly tilted, a little soft, with specks and a dark edge."""
    tilt = rng.choice([-1, 1]) * rng.uniform(0.7, 1.6)
    grey = page.convert("L").rotate(tilt, Image.Resampling.BICUBIC, fillcolor=250)
    grey = grey.filter(ImageFilter.GaussianBlur(rng.uniform(0.6, 0.9)))
    pixels = np.asarray(grey, dtype=float)
    height, width = pixels.shape
    # Toner is not pure black and paper is not pure white.
    pixels = 38 + pixels * (238 - 38) / 255 + rng.normal(0, 6, pixels.shape)
    specks = rng.random(pixels.shape) < 0.00012
    pixels[specks] -= 120
    edge = np.arange(width) / width
    pixels -= 70 * np.exp(-edge * 60)
    # One faint vertical streak, from dust on the glass.
    pixels[:, int(width * rng.uniform(0.3, 0.9))] -= 25
    pixels -= np.linspace(0, 8, height)[:, None]
    return _clip(pixels)


def _perspective(target: list[tuple[float, float]], size: tuple[int, int]) -> list[float]:
    """Pillow's eight numbers that map the photo's corners back onto the flat page."""
    width, height = size
    source = [(0, 0), (width, 0), (width, height), (0, height)]
    rows, values = [], []
    for (x, y), (u, v) in zip(target, source, strict=True):
        rows += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]
        values += [u, v]
    return np.linalg.solve(np.array(rows, float), np.array(values, float)).tolist()


def photo(page: Image.Image, rng: np.random.Generator) -> Image.Image:
    """A phone photo: the page on a desk at an angle, uneven light, a shadow and sensor noise."""
    page = page.resize(
        [round(side * PAGE_PIXELS / max(page.size)) for side in page.size],
        Image.Resampling.LANCZOS,
    )
    width, height = page.size
    size = (round(width * 1.12), round(height * 1.1))
    left, top = (size[0] - width) / 2, (size[1] - height) / 2
    lean = width * rng.uniform(0.02, 0.035)  # the far edge of the page looks narrower
    turn = height * rng.choice([-1, 1]) * rng.uniform(0.006, 0.014)
    far = rng.uniform(0.2, 1.8)  # how much of that falls on each side
    corners = [
        (left + lean * far, top + turn),
        (left + width - lean * (2 - far), top - turn),
        (left + width, top + height - turn * 0.5),
        (left, top + height + turn * 0.5),
    ]
    flat = page.transform(
        size,
        Image.Transform.PERSPECTIVE,
        _perspective(corners, page.size),
        Image.Resampling.BICUBIC,
    )
    mask = Image.new("L", size)
    ImageDraw.Draw(mask).polygon(corners, fill=255)
    grain = np.cumsum(rng.normal(0, 1.5, size[1]))
    grain -= np.linspace(grain[0], grain[-1], size[1])
    desk = np.array([112.0, 82.0, 58.0]) + grain[:, None, None] * 0.5
    desk = _clip(np.broadcast_to(desk, (size[1], size[0], 3)))
    # The page throws a soft shadow on the desk.
    below = Image.new("L", size)
    ImageDraw.Draw(below).polygon([(x + 14, y + 18) for x, y in corners], fill=130)
    desk.paste((20, 15, 10), mask=below.filter(ImageFilter.GaussianBlur(14)))
    desk.paste(flat, mask=mask.filter(ImageFilter.GaussianBlur(1)))
    pixels = np.asarray(desk.filter(ImageFilter.GaussianBlur(rng.uniform(0.8, 1.1))), dtype=float)

    down, across = np.mgrid[0 : size[1], 0 : size[0]]
    down, across = down / size[1], across / size[0]
    if rng.random() < 0.5:
        across = 1 - across
    # Light falls off to one side, and the phone's own shadow crosses the print.
    light = 0.98 - 0.22 * across - 0.08 * down
    slope, start = rng.uniform(0.3, 0.8), rng.uniform(0.45, 0.7)
    shadow = 1 / (1 + np.exp(-(down + slope * across - start) * 22))
    light *= 1 - 0.34 * shadow
    warmth = np.array([1.0, 0.965, 0.89])  # indoor bulbs
    pixels = pixels * light[..., None] * warmth + rng.normal(0, 5, pixels.shape)
    return _clip(pixels)


def as_pdf(pages: list[bytes], dpi: int) -> bytes:
    """Page images as a PDF with no text layer, as an office scanner saves them."""
    rl_config.useA85 = 0  # keep the JPEG bytes as they are; the text form is a quarter larger
    buffer = io.BytesIO()
    canvas = Canvas(buffer, invariant=1)
    for page in pages:
        image = ImageReader(io.BytesIO(page))
        width, height = (side * 72 / dpi for side in image.getSize())
        canvas.setPageSize((width, height))
        canvas.drawImage(image, 0, 0, width, height)
        canvas.showPage()
    canvas.save()
    return buffer.getvalue()


def make(invoice: Invoice) -> bytes:
    """The finished file for one invoice."""
    pdf = draw(invoice)
    if invoice.kind == "clean":
        return pdf
    rng = np.random.default_rng(zlib.crc32(invoice.name.encode()))
    if invoice.kind == "scan":
        pages = [_jpeg(scan(page, rng), 60) for page in render(pdf, SCAN_DPI)]
        return as_pdf(pages, SCAN_DPI)
    [page] = render(pdf, 220)
    return _jpeg(photo(page, rng), 74)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--out", type=Path, default=DOCUMENTS)
    parser.add_argument(
        "--to-print",
        type=Path,
        metavar="FOLDER",
        help="only write the undamaged pages of the scans and photos here, ready to print",
    )
    args = parser.parse_args()

    if args.to_print:
        args.to_print.mkdir(parents=True, exist_ok=True)
        for invoice in INVOICES:
            if invoice.kind != "clean":
                (args.to_print / f"{invoice.name}.pdf").write_bytes(draw(invoice))
        print(f"pages to print: {args.to_print}")
        return
    (args.out / "expected").mkdir(parents=True, exist_ok=True)
    for invoice in INVOICES:
        content = make(invoice)
        (args.out / invoice.file).write_bytes(content)
        answers = json.dumps(expected(invoice), indent=2, ensure_ascii=False) + "\n"
        (args.out / "expected" / f"{invoice.name}.json").write_text(answers, encoding="utf-8")
        print(f"{invoice.file}: {len(content) / 1024:.0f} KB")


if __name__ == "__main__":
    main()

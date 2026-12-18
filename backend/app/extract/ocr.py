"""Reads the words on a page image with the Tesseract program, on this machine."""

import io
import subprocess

import numpy as np
from PIL import Image, ImageFilter, ImageOps

from app.errors import InputError
from app.extract.words import Word

TIMEOUT_SECONDS = 40
# 11: find every word wherever it stands. The other modes expect paragraphs, and on a table they
# mix up cells whose lines are not level. layout.py puts the rows together instead.
COMMAND = ("tesseract", "stdin", "stdout", "-l", "eng", "--oem", "1", "--psm", "11", "tsv")
TEXT_COLUMN = 11
WORD_LEVEL = "5"
# Table rules come out as these characters.
RULES = "|_[]{}~=\u2014\u2013"

# Straightening: try small turns and keep the one whose rows of ink stand out the most.
MAX_TURN = 8.0
MIN_TURN = 0.2
WORKING_EDGE = 900

# A table rule is a dark line at least this long and at most this thick, in pixels at 300 dpi.
RULE_LENGTH = 110
RULE_THICKNESS = 12
# A pixel darker than this part of the paper around it counts as ink.
INK = 0.8
# The paper's shade is measured on a page this many times smaller.
PAPER_STEP = 8


class OcrError(InputError):
    """The page could not be read by Tesseract, through no fault of the file."""

    status_code = 503


def read_words(image: Image.Image) -> list[Word]:
    picture = io.BytesIO()
    clean(image).save(picture, "PNG", compress_level=1)
    try:
        done = subprocess.run(
            COMMAND,
            input=picture.getvalue(),
            capture_output=True,
            timeout=TIMEOUT_SECONDS,
            check=True,
        )
    except FileNotFoundError as error:
        raise OcrError(
            "This server cannot read scans or photos yet. Upload the PDF the supplier sent."
        ) from error
    except subprocess.TimeoutExpired as error:
        raise OcrError(
            "Reading the text on this page took too long. Try a clearer scan."
        ) from error
    except subprocess.CalledProcessError as error:
        raise OcrError("The text on this page could not be read. Try a clearer scan.") from error
    return parse_tsv(done.stdout.decode("utf-8", "replace"))


def parse_tsv(table: str) -> list[Word]:
    words = []
    for row in table.splitlines()[1:]:
        cells = row.split("\t")
        if len(cells) <= TEXT_COLUMN or cells[0] != WORD_LEVEL:
            continue
        text = cells[TEXT_COLUMN].strip().strip(RULES)
        if text:
            x, y, w, h = (float(cell) for cell in cells[6:10])
            words.append(Word(text, x, y, w, h))
    return words


def straighten(image: Image.Image) -> Image.Image:
    """Turns a page photographed or scanned at a slight angle so that its rows are level."""
    turn = _tilt(image)
    if abs(turn) < MIN_TURN:
        return image
    return image.rotate(turn, Image.Resampling.BICUBIC, expand=True, fillcolor="white")


def _tilt(image: Image.Image) -> float:
    small = ImageOps.grayscale(image)
    small.thumbnail((WORKING_EDGE, WORKING_EDGE))
    pixels = np.asarray(small, dtype=np.float32)
    # Only sharp changes from one row to the next count, so a soft shadow does not.
    edges = np.abs(np.diff(pixels, axis=0)).clip(0, 80)
    ink = Image.fromarray(edges)

    def sharpness(angle: float) -> float:
        rows = np.asarray(ink.rotate(angle, Image.Resampling.BILINEAR)).mean(axis=1)
        return float(np.square(np.diff(rows)).sum())

    # Level first, so that a page with nothing to go by is left as it is.
    coarse = sorted(np.arange(-MAX_TURN, MAX_TURN + 0.5, 0.5), key=abs)
    best = max(coarse, key=sharpness)
    return float(max((best + step / 10 for step in (0, -1, 1, -2, 2, -3, 3, -4, 4)), key=sharpness))


def clean(image: Image.Image) -> Image.Image:
    """Dark letters on plain white: shadows and shading evened out, table rules removed.

    Tesseract skips words in shadow and cells boxed in by rules.
    """
    grey = ImageOps.grayscale(image)
    small = grey.reduce(PAPER_STEP).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.BoxBlur(2))
    paper = np.asarray(small.resize(grey.size, Image.Resampling.BILINEAR), dtype=np.float32)
    level = np.asarray(grey, dtype=np.float32) / np.maximum(paper, 1)
    ink = level < INK
    level[_thin_lines(ink) | _thin_lines(ink.T).T] = 1
    return Image.fromarray((level.clip(0, 1) * 255).astype(np.uint8))


def _thin_lines(ink: np.ndarray) -> np.ndarray:
    """Pixels on long level lines, with a pixel around them for their soft edges."""
    lines = _runs(ink, RULE_LENGTH)
    lines &= ~_runs(lines.T, RULE_THICKNESS).T
    for _ in range(2):
        lines[1:] |= lines[:-1]
        lines[:-1] |= lines[1:]
    return lines


def _runs(ink: np.ndarray, length: int) -> np.ndarray:
    """Pixels that are part of at least `length` ink pixels in a row."""
    if ink.shape[1] < length:
        return np.zeros_like(ink)
    total = np.cumsum(np.pad(ink, ((0, 0), (1, 0))), axis=1, dtype=np.int32)
    starts = total[:, length:] - total[:, :-length] == length
    edges = np.zeros((ink.shape[0], ink.shape[1] + 1), dtype=np.int32)
    edges[:, : starts.shape[1]] += starts
    edges[:, length:] -= starts
    return np.cumsum(edges, axis=1)[:, :-1] > 0

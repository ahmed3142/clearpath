"""Tesseract is faked here, except in the last test, which needs the program."""

import shutil
import subprocess

import numpy as np
import pytest
from PIL import Image, ImageDraw

from app.extract import ocr
from app.extract.document import load
from app.extract.ocr import OcrError, _runs, clean, parse_tsv, read_words, straighten
from app.extract.words import Word
from tests.extract_sample import encoded, invoice, picture

TSV = (
    "level\tpage\tblock\tpar\tline\tword\tleft\ttop\twidth\theight\tconf\ttext\n"
    "4\t1\t1\t1\t1\t0\t5\t5\t90\t20\t-1\t\n"
    "5\t1\t1\t1\t1\t1\t10\t20\t30\t12\t96.5\t|1,234.50\n"
    "5\t1\t1\t1\t1\t2\t50\t20\t3\t12\t20\t|\n"
)


def test_words_come_with_their_boxes_and_without_table_rules():
    assert parse_tsv(TSV) == [Word("1,234.50", 10, 20, 30, 12)]


def test_tesseract_is_given_the_picture_and_a_time_limit(monkeypatch):
    def run(command, **options):
        assert command[0] == "tesseract"
        assert options["input"].startswith(b"\x89PNG")
        assert options["timeout"] == ocr.TIMEOUT_SECONDS
        return subprocess.CompletedProcess(command, 0, stdout=TSV.encode())

    monkeypatch.setattr(subprocess, "run", run)
    assert [word.text for word in read_words(Image.new("RGB", (200, 200), "white"))] == ["1,234.50"]


@pytest.mark.parametrize(
    ("failure", "message"),
    [
        (FileNotFoundError("tesseract"), "cannot read scans or photos"),
        (subprocess.TimeoutExpired("tesseract", 40), "took too long"),
        (subprocess.CalledProcessError(1, "tesseract"), "could not be read"),
    ],
)
def test_a_tesseract_failure_is_explained(monkeypatch, failure, message):
    def run(*_, **__):
        raise failure

    monkeypatch.setattr(subprocess, "run", run)
    with pytest.raises(OcrError, match=message) as caught:
        read_words(Image.new("RGB", (200, 200), "white"))
    assert caught.value.status_code == 503


def test_cleaning_removes_rules_and_shadow_but_keeps_letters():
    page = Image.new("L", (600, 400), 120)  # all in shadow
    draw = ImageDraw.Draw(page)
    draw.line((50, 100, 550, 100), fill=20, width=3)
    draw.line((300, 50, 300, 350), fill=20, width=3)
    draw.rectangle((100, 200, 108, 240), fill=20)  # as thick as the stem of a letter

    cleaned = np.asarray(clean(page))

    assert cleaned[100, 200] > 240
    assert cleaned[300, 300] > 240
    assert cleaned[220, 104] < 80
    assert cleaned[380, 580] > 240


def test_a_picture_too_small_for_rules_is_still_cleaned():
    assert clean(Image.new("L", (40, 40), 200)).getpixel((20, 20)) == 255


def test_a_tilted_page_is_made_level_and_a_level_one_is_left_alone():
    level = picture(invoice(), dpi=100)
    tilted = level.rotate(3, expand=True, fillcolor="white")

    assert straighten(level) is level
    assert abs(ocr._tilt(straighten(tilted))) < 0.3


@pytest.mark.skipif(shutil.which("tesseract") is None, reason="Tesseract is not installed")
def test_tesseract_reads_a_photo_of_an_invoice():
    photo = picture(invoice()).rotate(2, expand=True, fillcolor=(90, 80, 70))

    (page,) = load(encoded(photo, quality=75)).pages

    words = {word.text for word in page.words}
    assert {"ROUTER", "9,250.00", "20,940.00", "22,152.82"} <= words


@pytest.mark.parametrize("length", [1, 2, 5, 110])
def test_only_runs_that_are_long_enough_are_kept(length):
    row = [True] * (length - 1) + [False] + [True] * length + [False] + [True] * (length + 3)
    ink = np.array([row])
    kept = [False] * length + [True] * length + [False] + [True] * (length + 3)
    assert _runs(ink, length).tolist() == [kept]

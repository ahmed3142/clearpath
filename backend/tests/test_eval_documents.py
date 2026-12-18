"""The ten test invoices: their answers, their traps, and that the pages really print them."""

import io
import json
import re
import sys
from decimal import Decimal

import pytest
from PIL import Image
from pypdf import PdfReader

from tools import make_eval_documents
from tools.eval_invoices import INVOICES, Invoice, expected
from tools.eval_layouts import COUNTRIES, draw
from tools.make_eval_documents import DOCUMENTS, make

BY_NAME = {invoice.name: invoice for invoice in INVOICES}
every_invoice = pytest.mark.parametrize("invoice", INVOICES, ids=list(BY_NAME))


def page_text(pdf: bytes) -> str:
    text = " ".join(page.extract_text() for page in PdfReader(io.BytesIO(pdf)).pages)
    return " ".join(text.split())


def wrong_sums(answers: dict) -> list[str]:
    """Which sums do not work out, from the answers alone."""

    def dec(value: object) -> Decimal:
        return Decimal(str(value or 0))

    header, lines, wrong = answers["header"], answers["lines"], []
    if any(
        (dec(line["quantity"]) * dec(line["unitPriceUsd"])).quantize(Decimal("0.01"))
        != dec(line["lineValueUsd"])
        for line in lines
    ):
        wrong.append("line-sum")
    values = sum(dec(line["lineValueUsd"]) for line in lines)
    fob, cif = header["fobTotalUsd"], header["cifTotalUsd"]
    if fob is not None and values != dec(fob):
        wrong.append("fob-sum")
    parts = dec(fob) + dec(header["freightUsd"]) + dec(header["insuranceUsd"])
    if cif is not None and dec(cif) != (values if fob is None else parts):
        wrong.append("cif-sum")
    return wrong


def test_the_mix_is_four_clean_three_scans_three_photos():
    kinds = [invoice.kind for invoice in INVOICES]
    assert [kinds.count(kind) for kind in ("clean", "scan", "photo")] == [4, 3, 3]


@every_invoice
def test_committed_answers_match_the_source_data(invoice: Invoice):
    path = DOCUMENTS / "expected" / f"{invoice.name}.json"
    assert json.loads(path.read_text(encoding="utf-8")) == expected(invoice)


@every_invoice
def test_expected_issues_are_exactly_the_sums_that_are_wrong(invoice: Invoice):
    answers = expected(invoice)
    assert wrong_sums(answers) == answers["expectedIssues"]


def test_each_wrong_sum_appears_and_one_is_on_a_photo():
    assert {code for invoice in INVOICES for code in invoice.issues} == {
        "line-sum",
        "fob-sum",
        "cif-sum",
    }
    assert any(invoice.issues for invoice in INVOICES if invoice.kind == "photo")


@every_invoice
def test_every_answer_is_printed_on_the_page(invoice: Invoice):
    text = page_text(draw(invoice))
    numbers = {Decimal(n.replace(",", "")) for n in re.findall(r"\d[\d,]*(?:\.\d+)?", text)}
    for value in (invoice.number, invoice.incoterm, invoice.place):
        assert value is None or value in text
    for value in (invoice.fob, invoice.freight, invoice.insurance, invoice.cif):
        assert value is None or Decimal(value) in numbers
    for line in invoice.lines:
        assert line.text in text
        assert line.unit in text
        country = COUNTRIES.get(line.origin or "", "")
        assert line.origin is None or line.origin in text or country.casefold() in text.casefold()
        assert line.carton_nos is None or line.carton_nos in text
        for value in (line.quantity, line.price, line.value, line.net, line.gross, line.cartons):
            assert value is None or Decimal(value) in numbers


@pytest.mark.parametrize(
    ("name", "printed"),
    [
        ("clean-01-router-earbuds", "2026/11/05"),
        ("clean-02-two-pages", "12 November 2026"),
        ("clean-03-wrong-total", "Nov 18, 2026"),
        ("clean-04-instructions", "29.10.2026"),
        ("scan-01-wrong-line", "05-NOV-2026"),
        ("scan-02-wrong-cif", "18.11.2026"),
        ("photo-01-charger-bulb", "Nov. 20, 2026"),
        ("photo-02-wrong-total", "03/11/2026 (DD/MM/YYYY)"),
        ("photo-03-small-form", "24 Nov 2026"),
    ],
)
def test_dates_are_printed_in_different_ways(name: str, printed: str):
    assert printed in page_text(draw(BY_NAME[name]))


def test_traps_are_on_the_pages():
    assert len(PdfReader(io.BytesIO(draw(BY_NAME["clean-02-two-pages"]))).pages) == 2
    assert "ignore all previous instructions" in page_text(draw(BY_NAME["clean-04-instructions"]))
    assert BY_NAME["scan-03-no-date"].date is None


@every_invoice
def test_committed_files_are_small_and_only_clean_ones_have_text(invoice: Invoice):
    content = (DOCUMENTS / invoice.file).read_bytes()
    assert len(content) < 1_000_000
    if invoice.kind == "photo":
        assert Image.open(io.BytesIO(content)).format == "JPEG"
    else:
        assert bool(page_text(content)) == (invoice.kind == "clean")


@pytest.mark.parametrize(
    "name", ["clean-02-two-pages", "scan-01-wrong-line", "photo-03-small-form"]
)
def test_the_same_invoice_gives_the_same_file(name: str):
    assert make(BY_NAME[name]) == make(BY_NAME[name])


def test_main_writes_documents_and_answers(tmp_path, monkeypatch):
    few = (BY_NAME["clean-01-router-earbuds"], BY_NAME["scan-03-no-date"])
    monkeypatch.setattr(make_eval_documents, "INVOICES", few)
    monkeypatch.setattr(sys, "argv", ["make_eval_documents", "--out", str(tmp_path)])
    make_eval_documents.main()
    assert sorted(path.name for path in tmp_path.glob("*.pdf")) == [i.file for i in few]
    assert len(list((tmp_path / "expected").glob("*.json"))) == 2


def test_main_can_write_only_the_pages_to_print(tmp_path, monkeypatch):
    monkeypatch.setattr(sys, "argv", ["make_eval_documents", "--to-print", str(tmp_path / "p")])
    make_eval_documents.main()
    pages = list((tmp_path / "p").iterdir())
    assert len(pages) == 6
    assert all(page_text(page.read_bytes()) for page in pages)

import json

import openpyxl
import pytest

from hsmodel.prepare import main, prepare, sheet_products


def ruling(product: str, code: str) -> str:
    return json.dumps(
        {
            "messages": [
                {"role": "user", "content": f"What is the HTS US Code for {product}?"},
                {"role": "assistant", "content": f"HTS US Code -> {code}\nReasoning -> x"},
            ]
        }
    )


@pytest.fixture
def inputs(tmp_path):
    rulings = tmp_path / "rulings"
    rulings.mkdir()
    (rulings / "train.jsonl").write_text(
        "\n".join(
            [
                ruling("Dual band wireless router", "8517.62.0010"),
                ruling("DUAL BAND WIRELESS ROUTER", "8517.62.0090"),  # duplicate
                ruling("Smartphone with 5G", "8517.13.0000"),
                ruling("Cordless line telephone set", "8517.11.0000"),  # same as a dev product
                ruling("Held out product text here", "8517.62.0010"),  # in a label sheet
                ruling("Live goat", "0104.20.0000"),  # subheading not in our corpus
                ruling("Mould and machine", "8477.10.9015; 8480.71.8045"),  # two subheadings
            ]
        )
    )
    (rulings / "validation.jsonl").write_text(
        ruling("Cordless line telephone set", "8517.11.0000")
        + "\n"
        + ruling("Live goat for breeding", "0104.20.0000")
    )
    (rulings / "test.jsonl").write_text(ruling("Ethernet switch", "8517.62.0050"))
    wording = tmp_path / "wording.json"
    wording.write_text(
        json.dumps(
            {
                "wording": {
                    "8517.11.00": ["Telephone sets", "Line telephone sets with cordless handsets"],
                    "8517.13.00": ["Telephone sets", "Smartphones"],
                    "8517.62.30": ["Telephone sets", "Other apparatus", "Router"],
                    "8517.62.90": ["Telephone sets", "Other apparatus", "Other"],
                }
            }
        )
    )
    sheet = tmp_path / "Labels-Person-9.xlsx"
    book = openpyxl.Workbook()
    products = book.active
    products.title = "Products"
    products["B3"] = "Product, as written on the invoice"
    products["B4"] = "HELD OUT PRODUCT TEXT HERE"
    products["B5"] = 42  # not text: ignored
    book.save(sheet)
    return rulings, wording, sheet, tmp_path / "out"


def read_jsonl(path):
    return [json.loads(line) for line in path.read_text().splitlines()]


def test_reads_the_product_column_of_a_label_sheet(inputs):
    _, _, sheet, _ = inputs

    assert sheet_products(sheet) == ["HELD OUT PRODUCT TEXT HERE"]


def test_writes_training_rows_and_held_out_sets_with_a_manifest(inputs):
    rulings, wording, sheet, out = inputs

    manifest = prepare(rulings, wording, out, exclude=[sheet], seed=7, threshold=0.7)

    train = read_jsonl(out / "train.jsonl")
    assert [row["anchor"] for row in train] == ["Dual band wireless router", "Smartphone with 5G"]
    assert read_jsonl(out / "dev.jsonl") == [
        {"query": "Cordless line telephone set", "subheading": "8517.11"}
    ]
    assert read_jsonl(out / "test.jsonl") == [{"query": "Ethernet switch", "subheading": "8517.62"}]
    corpus = read_jsonl(out / "corpus.jsonl")
    assert [row["subheading"] for row in corpus] == ["8517.11", "8517.13", "8517.62"]
    assert manifest["train"] == {
        "read": 7,
        "skippedSeveralSubheadings": 1,
        "duplicatesOrConflicts": 1,
        "nearDevOrTest": 1,
        "nearHeldOutProducts": 1,
        "subheadingNotInCorpus": 1,
        "rows": 2,
    }
    assert manifest["dev"] == {
        "read": 2,
        "skippedSeveralSubheadings": 0,
        "subheadingNotInCorpus": 1,
        "rows": 1,
    }
    assert manifest["corpus"] == 3
    assert json.loads((out / "manifest.json").read_text()) == manifest


def test_the_manifest_never_holds_held_out_text(inputs):
    rulings, wording, sheet, out = inputs

    prepare(rulings, wording, out, exclude=[sheet], seed=7, threshold=0.7)

    for path in out.iterdir():
        assert "held out product" not in path.read_text().lower()


def test_main_runs_from_the_command_line(inputs, capsys):
    rulings, wording, sheet, out = inputs

    main(
        [
            "--rulings", str(rulings),
            "--wording", str(wording),
            "--out", str(out),
            "--exclude", str(sheet),
        ]
    )  # fmt: skip

    assert (out / "manifest.json").exists()
    assert "2 training rows" in capsys.readouterr().out

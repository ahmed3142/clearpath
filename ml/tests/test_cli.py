"""The three commands, run end to end."""

import json
import sys

import pytest

from hs import baseline, keyword_search
from hs import score as score_cli
from hs.tariff import load_tariff


def run(monkeypatch, module, *args: str) -> None:
    monkeypatch.setattr(sys, "argv", ["prog", *args])
    module.main()


def test_keyword_search_prints_three_suggestions(monkeypatch, capsys):
    run(monkeypatch, keyword_search, "Smartphones")

    lines = capsys.readouterr().out.splitlines()
    assert len(lines) == 3
    assert lines[0].startswith("1. 8517.13.00")


def test_baseline_writes_predictions_and_a_report(monkeypatch, tmp_path, capsys):
    monkeypatch.setattr(baseline, "REPORTS", tmp_path)
    monkeypatch.setattr(baseline, "PREDICTIONS", tmp_path / "p.jsonl")
    monkeypatch.setattr(baseline, "REPORT", tmp_path / "r.json")

    baseline.main()

    report = json.loads((tmp_path / "r.json").read_text())
    assert report["engine"] == "keyword search (BM25)"
    assert report["all"]["items"] == len((tmp_path / "p.jsonl").read_text().splitlines())
    assert "| all (" in capsys.readouterr().out


def test_score_command_scores_a_predictions_file(monkeypatch, tmp_path, capsys):
    pred = tmp_path / "p.jsonl"
    pred.write_text(json.dumps({"id": "sample-01", "candidates": []}) + "\n")

    run(monkeypatch, score_cli, "--pred", str(pred), "--out", str(tmp_path / "r.json"))

    report = json.loads((tmp_path / "r.json").read_text())
    assert report["all"]["noPrediction"] == report["all"]["items"] - 1
    assert "line" in capsys.readouterr().out


def test_a_tariff_file_in_the_wrong_format_is_refused(tmp_path):
    bad = tmp_path / "tariff.csv"
    bad.write_text("code,description\n85176230,Router\n")

    with pytest.raises(ValueError, match="85176230"):
        load_tariff(bad)

import json

import tools.score_hs_rulings as score_hs_rulings
from app.hs.keyword import KeywordIndex
from tests.hs_fakes import WORDING, FakeEncoder, fake_index, fake_vectors
from tests.test_hs_suggest import SHORT


def test_rankings_are_cut_to_ten_subheadings_in_first_seen_order():
    codes = ["8517.62.30", "8517.62.90", "8517.13.00"] + [f"01{n:02d}.10.00" for n in range(20)]

    assert score_hs_rulings.by_subheading(codes)[:3] == ["8517.62", "8517.13", "0100.10"]
    assert len(score_hs_rulings.by_subheading(codes)) == 10


def test_every_search_is_scored_on_the_same_rows():
    rows = [{"query": "wifi router", "subheading": "8517.62"}]
    rankers = score_hs_rulings.rankers(fake_index(), KeywordIndex(SHORT.items()), WORDING)

    scores = {name: score_hs_rulings.score(rows, ranker) for name, ranker in rankers.items()}

    assert set(scores) == {"keyword"} | {f"model + keyword x{w}" for w in score_hs_rulings.WEIGHTS}
    assert all(result["subheading"]["top1"] == 1.0 for result in scores.values())


def test_main_prints_one_line_per_search(tmp_path, monkeypatch, capsys):
    (tmp_path / "dev.jsonl").write_text(json.dumps({"query": "LED lamp", "subheading": "8539.52"}))
    monkeypatch.setattr(score_hs_rulings, "OnnxEncoder", FakeEncoder)
    monkeypatch.setattr(score_hs_rulings, "load_vectors", fake_vectors)
    monkeypatch.setattr(score_hs_rulings, "load_wording", lambda: WORDING)
    monkeypatch.setattr(score_hs_rulings, "get_tariff", lambda: _Tariff())

    score_hs_rulings.main(["--data", str(tmp_path)])

    lines = capsys.readouterr().out.splitlines()
    assert len(lines) == 1 + len(score_hs_rulings.WEIGHTS)
    assert all(line.startswith("dev ") for line in lines)


def test_another_model_is_scored_with_vectors_built_in_memory(tmp_path, monkeypatch, capsys):
    (tmp_path / "dev.jsonl").write_text(json.dumps({"query": "LED lamp", "subheading": "8539.52"}))
    opened = []
    monkeypatch.setattr(
        score_hs_rulings, "OnnxEncoder", lambda path: opened.append(path) or FakeEncoder()
    )
    monkeypatch.setattr(score_hs_rulings, "load_wording", lambda: WORDING)
    monkeypatch.setattr(score_hs_rulings, "get_tariff", lambda: _Tariff())

    score_hs_rulings.main(["--data", str(tmp_path), "--model", str(tmp_path / "other.onnx")])

    assert opened == [tmp_path / "other.onnx"]
    assert "x0.0 " in capsys.readouterr().out


class _Line:
    def __init__(self, code: str, description: str) -> None:
        self.code, self.description = code, description


class _Tariff:
    lines = tuple(_Line(code, text) for code, text in SHORT.items())

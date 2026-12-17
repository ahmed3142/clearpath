import tools.build_hs_index as build_hs_index
from app.hs.vectors import load_vectors
from tests.hs_fakes import WORDING, FakeEncoder


def test_main_encodes_the_wording_and_saves_checked_vectors(tmp_path, monkeypatch, capsys):
    sources = {name: tmp_path / name for name in ("model", "tokenizer", "wording")}
    for path in sources.values():
        path.write_bytes(path.name.encode())
    out = tmp_path / "vectors.npz"
    monkeypatch.setattr(build_hs_index, "OnnxEncoder", FakeEncoder)
    monkeypatch.setattr(build_hs_index, "load_wording", lambda: WORDING)
    monkeypatch.setattr(build_hs_index, "SOURCES", sources)
    monkeypatch.setattr(build_hs_index, "VECTORS_FILE", out)

    build_hs_index.main()

    assert load_vectors(out, sources).codes == tuple(sorted(WORDING))
    assert "5 lines and 4 subheadings" in capsys.readouterr().out

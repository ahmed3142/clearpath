import json

import numpy as np
import pytest

import app.hs.vectors as vectors_module
from app.hs.vectors import (
    StaleVectorsError,
    check_codes,
    load_vectors,
    load_wording,
    save_vectors,
)
from tests.hs_fakes import WORDING, fake_vectors


@pytest.fixture
def files(tmp_path):
    sources = {
        "model": tmp_path / "model.onnx",
        "tokenizer": tmp_path / "tokenizer.json",
        "wording": tmp_path / "wording.json",
    }
    sources["model"].write_bytes(b"model v1")
    sources["tokenizer"].write_text('{"model": "wordpiece"}')
    sources["wording"].write_text(json.dumps({"wording": WORDING}))
    return sources, tmp_path / "vectors.npz"


def test_vectors_survive_a_save_and_load(files):
    sources, out = files
    vectors = fake_vectors()

    manifest = save_vectors(vectors, out, sources)
    loaded = load_vectors(out, sources)

    assert loaded.codes == vectors.codes
    assert loaded.subheadings == vectors.subheadings
    assert np.allclose(loaded.code_vectors, vectors.code_vectors, atol=1e-3)
    assert loaded.code_vectors.dtype == np.float32
    assert manifest["codes"] == len(WORDING)
    assert json.loads(out.with_suffix(".json").read_text()) == manifest


@pytest.mark.parametrize("changed", ["model", "tokenizer", "wording"])
def test_vectors_from_another_source_file_are_refused(files, changed):
    sources, out = files
    save_vectors(fake_vectors(), out, sources)
    sources[changed].write_bytes(b"something else")

    with pytest.raises(StaleVectorsError, match=f"another {changed} file"):
        load_vectors(out, sources)


def test_vectors_built_with_other_encoder_settings_are_refused(files, monkeypatch):
    sources, out = files
    save_vectors(fake_vectors(), out, sources)
    monkeypatch.setattr(vectors_module, "SETTINGS", {"queryPrefix": "", "maxTokens": 512})

    with pytest.raises(StaleVectorsError, match="other encoder settings"):
        load_vectors(out, sources)


def test_wording_is_read_from_the_built_file(files):
    sources, _ = files

    assert load_wording(sources["wording"]) == WORDING


def test_codes_that_agree_everywhere_pass():
    check_codes(fake_vectors(), WORDING, WORDING)


def test_a_tariff_code_with_no_vector_stops_the_app():
    with pytest.raises(StaleVectorsError, match=r"vectors and the tariff.*9999\.99\.99"):
        check_codes(fake_vectors(), WORDING, [*WORDING, "9999.99.99"])


def test_wording_for_a_code_not_in_the_tariff_stops_the_app():
    wording = {**WORDING, "9999.99.99": ["Something new"]}

    with pytest.raises(StaleVectorsError, match=r"wording and the tariff.*9999\.99\.99"):
        check_codes(fake_vectors(), wording, WORDING)

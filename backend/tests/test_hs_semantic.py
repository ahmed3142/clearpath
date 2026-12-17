import numpy as np
import pytest

import app.hs.semantic as semantic
from app.hs.semantic import Vectors
from tests.hs_fakes import WORDING, FakeEncoder, fake_index, fake_vectors


def test_the_closest_subheading_comes_first_and_its_best_line_leads():
    hits = fake_index().search_many(["WIFI6 DUAL BAND ROUTER"])[0]

    assert hits[0].code == "8517.62.30"
    assert hits[0].subheading_rank == 1
    assert hits[1].code == "8517.62.90"  # same subheading, but "Other" shares no words
    assert hits[0].score > hits[1].score


def test_each_text_gets_its_own_ranking_from_one_batch():
    encoder = FakeEncoder()
    index = semantic.SemanticIndex(encoder, fake_vectors())

    router, lamp = index.search_many(["wifi router", "LED lamp E27"], limit=2)

    assert router[0].code == "8517.62.30"
    assert lamp[0].code == "8539.52.00"
    assert len(router) == len(lamp) == 2
    assert encoder.calls == 1


def test_only_lines_in_the_closest_subheadings_are_ranked(monkeypatch):
    monkeypatch.setattr(semantic, "SUBHEADINGS_SEARCHED", 1)

    hits = fake_index().search_many(["wifi router"])[0]

    assert {hit.code for hit in hits} == {"8517.62.30", "8517.62.90"}


def test_no_texts_means_no_search():
    encoder = FakeEncoder()

    assert semantic.SemanticIndex(encoder, fake_vectors()).search_many([]) == []
    assert encoder.calls == 0


def test_vectors_must_line_up_with_codes_and_subheadings():
    good = fake_vectors()
    two = np.ones((2, 3), dtype=np.float32)
    with pytest.raises(ValueError, match="per tariff line"):
        Vectors(good.codes, two, good.subheadings, good.subheading_vectors)
    with pytest.raises(ValueError, match="per subheading"):
        Vectors(good.codes, good.code_vectors, good.subheadings, two)
    with pytest.raises(ValueError, match="differ in length"):
        Vectors(good.codes, good.code_vectors, good.subheadings, good.subheading_vectors[:, :3])
    with pytest.raises(ValueError, match=r"8517\.62"):
        Vectors(
            good.codes,
            good.code_vectors,
            tuple(s if s != "8517.62" else "9999.99" for s in good.subheadings),
            good.subheading_vectors,
        )


def test_the_index_build_covers_every_code_and_subheading():
    vectors = fake_vectors()

    assert vectors.codes == tuple(sorted(WORDING))
    assert vectors.subheadings == ("5205.11", "8517.13", "8517.62", "8539.52")
    assert np.allclose(np.linalg.norm(vectors.code_vectors, axis=1), 1)

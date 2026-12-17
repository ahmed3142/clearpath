import numpy as np
import pytest

from app.hs.encoder import MAX_TOKENS, TOKENIZER_FILE, OnnxEncoder

encoder = OnnxEncoder()


def test_vectors_are_unit_length_rows_of_the_model_size():
    vectors = encoder.encode(["wifi router", "cotton yarn"])

    assert vectors.shape == (2, encoder.dimension)
    assert vectors.dtype == np.float32
    assert np.allclose(np.linalg.norm(vectors, axis=1), 1, atol=1e-3)


def test_no_texts_give_an_empty_matrix():
    assert encoder.encode([]).shape == (0, encoder.dimension)


def test_a_vector_does_not_depend_on_the_other_texts():
    texts = [f"router model {n}" for n in range(70)] + ["a much longer text " * 30]

    together = encoder.encode(texts)
    alone = np.concatenate([encoder.encode([text]) for text in (texts[0], texts[-1])])

    assert np.allclose(together[[0, -1]], alone, atol=1e-6)


def test_text_past_the_token_limit_is_cut_not_refused():
    long, longer = encoder.encode(["cotton " * MAX_TOKENS, "cotton " * (MAX_TOKENS * 2)])

    assert np.allclose(long, longer, atol=1e-6)


def test_similar_products_sit_closer_than_unrelated_ones():
    router, wifi, yarn = encoder.encode(["wireless router", "wifi router", "cotton yarn"])

    assert router @ wifi > router @ yarn


def test_a_missing_model_file_says_which_and_where_to_look(tmp_path):
    with pytest.raises(FileNotFoundError, match=r"model\.onnx is missing.*MODEL\.md"):
        OnnxEncoder(tmp_path / "model.onnx", TOKENIZER_FILE)

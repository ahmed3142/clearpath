"""Encode every tariff line and subheading with our HS model, for search by meaning.

    uv run python -m tools.build_hs_index

Run it after a new model (app/hs/data/model.onnx) or a new wording.json. The subheading
texts come from ml/hsmodel/corpus.py, the same code that built the training data, so the
model meets the texts it was trained on.
"""

import sys
from pathlib import Path

from app.hs.encoder import Encoder, OnnxEncoder
from app.hs.semantic import Vectors
from app.hs.vectors import SOURCES, VECTORS_FILE, load_wording, save_vectors

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "ml"))
from hsmodel.corpus import subheading_texts  # ml/ is on the path just above


def build_vectors(encoder: Encoder, wording: dict[str, list[str]]) -> Vectors:
    """Vectors for each code's full wording path and for each subheading's text."""
    codes = sorted(wording)
    texts = subheading_texts(wording)
    return Vectors(
        codes=tuple(codes),
        code_vectors=encoder.encode([" > ".join(wording[code]) for code in codes]),
        subheadings=tuple(texts),
        subheading_vectors=encoder.encode(list(texts.values())),
    )


def main() -> None:
    vectors = build_vectors(OnnxEncoder(), load_wording())
    manifest = save_vectors(vectors, VECTORS_FILE, SOURCES)
    print(f"{manifest['codes']} lines and {manifest['subheadings']} subheadings -> {VECTORS_FILE}")


if __name__ == "__main__":
    main()

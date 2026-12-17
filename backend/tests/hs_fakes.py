"""A tiny stand-in for our model: one dimension per known word, so tests can reason
about rankings without loading the real model."""

import numpy as np

from app.hs.semantic import SemanticIndex, Vectors
from tools.build_hs_index import build_vectors

VOCABULARY = ("router", "modem", "wifi", "smartphone", "phone", "lamp", "led", "cotton", "yarn")

WORDING = {
    "8517.13.00": ["Telephone sets", "Smartphones"],
    "8517.62.30": ["Telephone sets", "Machines for reception", "Modem; router; wifi"],
    "8517.62.90": ["Telephone sets", "Machines for reception", "Other"],
    "8539.52.00": ["Electric lamps", "LED lamps"],
    "5205.11.00": ["Cotton yarn", "Single yarn"],
}


class FakeEncoder:
    def __init__(self) -> None:
        self.calls = 0

    def encode(self, texts: list[str]) -> np.ndarray:
        self.calls += 1
        rows = []
        for text in texts:
            words = text.lower().replace(";", " ").split()
            counts = [float(sum(word.startswith(term) for word in words)) for term in VOCABULARY]
            vector = np.array([*counts, 0.1])  # never all zeros
            rows.append(vector / np.linalg.norm(vector))
        return np.array(rows, dtype=np.float32).reshape(len(texts), len(VOCABULARY) + 1)


def fake_vectors() -> Vectors:
    return build_vectors(FakeEncoder(), WORDING)


def fake_index() -> SemanticIndex:
    return SemanticIndex(FakeEncoder(), fake_vectors())

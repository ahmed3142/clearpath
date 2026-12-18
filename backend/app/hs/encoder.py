"""Text to vectors with our fine-tuned model, on the CPU and offline (no PyTorch).

The model is bge-small-en-v1.5 fine-tuned on US customs rulings (see ml/), exported to
ONNX with int8 weights. Its output is already pooled and normalised, so the dot product
of two vectors is their cosine similarity.
"""

from pathlib import Path
from typing import Protocol

import numpy as np
import onnxruntime as ort
from tokenizers import Encoding, Tokenizer, Truncation

DATA_DIR = Path(__file__).with_name("data")
MODEL_FILE = DATA_DIR / "model.onnx"
TOKENIZER_FILE = DATA_DIR / "tokenizer.json"
# bge's instruction for short search queries, as in training; tariff texts get none.
QUERY_PREFIX = "Represent this sentence for searching relevant passages: "
MAX_TOKENS = 256


class Encoder(Protocol):
    def encode(self, texts: list[str]) -> np.ndarray:
        """One unit-length row per text."""
        ...


class OnnxEncoder:
    """Our model, run by onnxruntime one text at a time.

    Texts are never batched together. An int8 model scales its numbers by what is in the
    whole input, so in a batch one invoice line's vector would shift with the other lines
    and the padding. Alone, a text always gets the same vector, and the CPU does less work
    because no text is padded to the length of a longer one.
    """

    def __init__(self, model: Path = MODEL_FILE, tokenizer: Path = TOKENIZER_FILE) -> None:
        for path in (model, tokenizer):
            if not path.is_file():
                raise FileNotFoundError(
                    f"The HS model file {path.name} is missing from {path.parent}. "
                    "See app/hs/data/MODEL.md."
                )
        self._tokenizer = Tokenizer.from_file(str(tokenizer)).compile()
        self._truncation = Truncation(MAX_TOKENS)
        # One thread per text. Left alone, onnxruntime starts one for every core it can see, and
        # in a container held to 1 CPU they fight over it: 100 long lines took 48 s, not 3 s.
        options = ort.SessionOptions()
        options.intra_op_num_threads = 1
        self._session = ort.InferenceSession(
            str(model), options, providers=["CPUExecutionProvider"]
        )
        self.dimension = int(self._session.get_outputs()[0].shape[-1])

    def encode(self, texts: list[str]) -> np.ndarray:
        if not texts:
            return np.zeros((0, self.dimension), dtype=np.float32)
        encodings = self._tokenizer.encode_batch(texts, truncation=self._truncation)
        return np.stack([self._vector(item) for item in encodings])

    def _vector(self, encoding: Encoding) -> np.ndarray:
        feed = {
            "input_ids": np.array([encoding.ids], dtype=np.int64),
            "attention_mask": np.array([encoding.attention_mask], dtype=np.int64),
            "token_type_ids": np.array([encoding.type_ids], dtype=np.int64),
        }
        return self._session.run(["embedding"], feed)[0][0].astype(np.float32)

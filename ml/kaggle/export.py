"""Export the tuned model to ONNX, shrink it two ways, and check how each one ranks.

Runs on Kaggle (CPU is enough), with the training notebook's output and the training
dataset as inputs. The backend then runs the model with onnxruntime alone: no PyTorch,
no GPU, no internet. Writes to /kaggle/working/hs-onnx/:

    model-fp32.onnx         full precision; inputs input_ids, attention_mask,
                            token_type_ids; output "embedding", CLS-pooled and L2-normalised
    model-int8.onnx         every weight shrunk to int8 (smallest, least faithful)
    model-int8-matmul.onnx  only the matrix multiplications shrunk, one scale per channel
    tokenizer.json          the matching tokenizer
    export.json             each version's closeness to the trained model and its dev
                            scores (test only for the trained model); the backend's version
                            is chosen on dev only
"""

import json
import subprocess
import sys
import time
from pathlib import Path

# Kaggle images have torch but not onnxruntime.
subprocess.run([sys.executable, "-m", "pip", "install", "-q", "onnx", "onnxruntime"], check=True)

import numpy as np  # noqa: E402 (installed just above)
import onnxruntime as ort  # noqa: E402 (installed just above)
import torch  # noqa: E402 (installed just above)
from onnxruntime.quantization import QuantType, quantize_dynamic  # noqa: E402 (installed just above)
from transformers import AutoModel, AutoTokenizer  # noqa: E402 (installed just above)

QUERY_PREFIX = "Represent this sentence for searching relevant passages: "
MAX_TOKENS = 256
BATCH = 64
TOP_K = 10
OPSET = 17
INPUTS = ("input_ids", "attention_mask", "token_type_ids")

INPUT = Path("/kaggle/input")
MODEL = next(INPUT.rglob("hs-bge-small/config.json")).parent
DATA = next(INPUT.rglob("manifest.json")).parent
OUT = Path("/kaggle/working/hs-onnx")


def read_jsonl(name: str) -> list[dict]:
    lines = (DATA / name).read_text(encoding="utf-8").splitlines()
    return [json.loads(line) for line in lines if line.strip()]


def load_ranking_scores():
    sys.path.insert(0, str(DATA))  # the bundle ships hsmodel/metrics.py as hs_metrics.py
    from hs_metrics import ranking_scores

    return ranking_scores


class Embedder(torch.nn.Module):
    """The transformer plus the model's own pooling: the [CLS] vector, L2-normalised."""

    def __init__(self, model: torch.nn.Module) -> None:
        super().__init__()
        self.model = model

    def forward(self, input_ids, attention_mask, token_type_ids):
        hidden = self.model(
            input_ids=input_ids, attention_mask=attention_mask, token_type_ids=token_type_ids
        ).last_hidden_state
        return torch.nn.functional.normalize(hidden[:, 0], p=2, dim=1)


def export(embedder: Embedder, tokenizer, path: Path) -> str:
    sample = tokenizer(["wireless router"], return_tensors="pt")
    args = tuple(sample[name] for name in INPUTS)
    axes = {name: {0: "batch", 1: "tokens"} for name in INPUTS} | {"embedding": {0: "batch"}}
    common = {
        "input_names": list(INPUTS),
        "output_names": ["embedding"],
        "dynamic_axes": axes,
        "opset_version": OPSET,
    }
    try:
        torch.onnx.export(embedder, args, str(path), dynamo=False, **common)
        return "torchscript"
    except Exception as error:  # the old exporter may be gone in a newer torch
        print(f"torchscript export failed ({error}); trying dynamo", flush=True)
        torch.onnx.export(embedder, args, str(path), dynamo=True, external_data=False, **common)
        return "dynamo"


SHRINKS = {
    "int8": {},
    "int8-matmul": {"op_types_to_quantize": ["MatMul"], "per_channel": True},
}


def shrink(fp32: Path) -> dict[str, Path]:
    """Each int8 version that could be made; one that fails is reported, not fatal."""
    made = {}
    for name, options in SHRINKS.items():
        path = fp32.with_name(f"model-{name}.onnx")
        try:
            quantize_dynamic(str(fp32), str(path), weight_type=QuantType.QInt8, **options)
        except Exception as error:
            print(f"{name} failed: {error}", flush=True)
            continue
        made[name] = path
    return made


def torch_encode(embedder: Embedder, tokenizer, texts: list[str]) -> np.ndarray:
    chunks = []
    with torch.no_grad():
        for start in range(0, len(texts), BATCH):
            batch = tokenizer(
                texts[start : start + BATCH],
                padding=True,
                truncation=True,
                max_length=MAX_TOKENS,
                return_tensors="pt",
            )
            chunks.append(embedder(*(batch[name] for name in INPUTS)).numpy())
    return np.concatenate(chunks)


def onnx_encode(session: ort.InferenceSession, tokenizer, texts: list[str]) -> np.ndarray:
    """One text at a time, as the backend runs it: in a batch, int8 scales each text by
    what else is in the batch, padding included."""
    rows = []
    for text in texts:
        encoded = tokenizer([text], truncation=True, max_length=MAX_TOKENS, return_tensors="np")
        feed = {name: encoded[name].astype(np.int64) for name in INPUTS}
        rows.append(session.run(["embedding"], feed)[0][0])
    return np.stack(rows)


def main() -> None:
    started = time.time()
    OUT.mkdir(parents=True, exist_ok=True)
    ranking_scores = load_ranking_scores()
    tokenizer = AutoTokenizer.from_pretrained(MODEL)
    model = AutoModel.from_pretrained(MODEL, attn_implementation="eager").eval()
    embedder = Embedder(model).eval()

    fp32 = OUT / "model-fp32.onnx"
    exporter = export(embedder, tokenizer, fp32)
    tokenizer.backend_tokenizer.save(str(OUT / "tokenizer.json"))
    variants = {"fp32": fp32} | shrink(fp32)

    corpus = read_jsonl("corpus.jsonl")
    codes = [row["subheading"] for row in corpus]
    texts = [row["text"] for row in corpus]
    result: dict = {"exporter": exporter, "opset": OPSET, "maxTokens": MAX_TOKENS}

    encoders = {"torch": lambda batch: torch_encode(embedder, tokenizer, batch)}
    for name, path in variants.items():
        session = ort.InferenceSession(str(path), providers=["CPUExecutionProvider"])
        encoders[name] = lambda batch, session=session: onnx_encode(session, tokenizer, batch)

    probe = texts[:100] + [QUERY_PREFIX + row["query"] for row in read_jsonl("dev.jsonl")[:100]]
    reference = encoders["torch"](probe)
    result["cosineToTorch"] = {}
    for name in variants:
        same = (reference * encoders[name](probe)).sum(1)
        result["cosineToTorch"][name] = {"min": float(same.min()), "mean": float(same.mean())}
        print(f"cosine torch vs {name}: min {same.min():.4f} mean {same.mean():.4f}", flush=True)

    # Test only for the trained model, which was reported before. A version is chosen on dev,
    # then scored once on test through the backend (backend/tools/score_hs_rulings.py).
    for name, encode in encoders.items():
        documents = encode(texts)
        for split in ("dev", "test") if name == "torch" else ("dev",):
            rows = read_jsonl(f"{split}.jsonl")
            queries = encode([QUERY_PREFIX + row["query"] for row in rows])
            best = np.argsort(-(queries @ documents.T), axis=1)[:, :TOP_K]
            ranked = [[codes[index] for index in row] for row in best]
            scores = ranking_scores(ranked, [row["subheading"] for row in rows])
            result.setdefault(name, {})[split] = scores
            print(f"{name} {split}: top3 {scores['subheading']['top3']:.3f}", flush=True)

    result["sizeBytes"] = {name: path.stat().st_size for name, path in variants.items()}
    result["versions"] = {"torch": torch.__version__, "onnxruntime": ort.__version__}
    result["seconds"] = round(time.time() - started)
    (OUT / "export.json").write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()

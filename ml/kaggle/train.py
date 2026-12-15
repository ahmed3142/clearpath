"""Fine-tune bge-small-en-v1.5 to match products to tariff subheadings. Runs on Kaggle.

hsmodel.bundle pushes this as a private notebook with a GPU and the private dataset
clearpath-hs-training. It writes to /kaggle/working:

    metrics.json   the base and tuned model on the rulings' dev and test splits,
                   dev after every epoch, the settings, versions and timings
    hs-bge-small/  the tuned model from the epoch that did best on dev

The epoch is chosen on dev only. Test is scored once per model, at the end.
"""

import json
import os
import sys
import time
from importlib.metadata import version
from pathlib import Path

os.environ["WANDB_DISABLED"] = "true"  # Kaggle images ship wandb; never prompt for it
os.environ["TOKENIZERS_PARALLELISM"] = "false"

import torch
from datasets import Dataset
from sentence_transformers import (
    SentenceTransformer,
    SentenceTransformerTrainer,
    SentenceTransformerTrainingArguments,
    losses,
)
from sentence_transformers.training_args import BatchSamplers
from transformers import TrainerCallback

BASE_MODEL = "BAAI/bge-small-en-v1.5"
# bge's instruction for short search queries; documents get no prefix.
QUERY_PREFIX = "Represent this sentence for searching relevant passages: "
EPOCHS = 3
BATCH_SIZE = 64
LEARNING_RATE = 3e-5
WARMUP_STEPS = 100
MAX_TOKENS = 256
SEED = 42
ENCODE_BATCH = 256
TOP_K = 10

WORKING = Path("/kaggle/working")
MODEL_DIR = WORKING / "hs-bge-small"
DATA = next(Path("/kaggle/input").rglob("manifest.json")).parent


def read_jsonl(name: str) -> list[dict]:
    lines = (DATA / name).read_text(encoding="utf-8").splitlines()
    return [json.loads(line) for line in lines if line.strip()]


def load_ranking_scores():
    sys.path.insert(0, str(DATA))  # the bundle ships hsmodel/metrics.py as hs_metrics.py
    from hs_metrics import ranking_scores

    return ranking_scores


ranking_scores = load_ranking_scores()
CORPUS = read_jsonl("corpus.jsonl")
CODES = [row["subheading"] for row in CORPUS]
TEXTS = [row["text"] for row in CORPUS]
DEV = read_jsonl("dev.jsonl")
TEST = read_jsonl("test.jsonl")


def evaluate(model: SentenceTransformer, rows: list[dict]) -> dict:
    """Rank all subheadings for each query by cosine similarity and score the top 10."""
    with torch.no_grad():
        texts = model.encode(
            TEXTS, batch_size=ENCODE_BATCH, normalize_embeddings=True, convert_to_tensor=True
        )
        queries = model.encode(
            [QUERY_PREFIX + row["query"] for row in rows],
            batch_size=ENCODE_BATCH,
            normalize_embeddings=True,
            convert_to_tensor=True,
        )
        best = (queries @ texts.T).topk(TOP_K, dim=1).indices.cpu().tolist()
    ranked = [[CODES[index] for index in row] for row in best]
    return ranking_scores(ranked, [row["subheading"] for row in rows])


def summary(scores: dict) -> str:
    sub, head = scores["subheading"], scores["heading"]
    return (
        f"6-digit top1 {sub['top1']:.3f} top3 {sub['top3']:.3f} top10 {sub['top10']:.3f} | "
        f"4-digit top1 {head['top1']:.3f} top3 {head['top3']:.3f} | mrr10 {scores['mrr10']:.3f}"
    )


class KeepBestOnDev(TrainerCallback):
    """Score dev after each epoch and save the model when it beats the best so far."""

    def __init__(self, model: SentenceTransformer) -> None:
        self.model = model
        self.best: tuple[float, float] | None = None
        self.history: list[dict] = []

    def on_epoch_end(self, args, state, control, **kwargs):
        scores = evaluate(self.model, DEV)
        epoch = round(state.epoch)
        self.history.append({"epoch": epoch, "dev": scores})
        print(f"epoch {epoch} dev: {summary(scores)}", flush=True)
        key = (scores["subheading"]["top3"], scores["mrr10"])
        if self.best is None or key > self.best:
            self.best = key
            self.model.save(str(MODEL_DIR))
            print(f"epoch {epoch} is the best so far: saved", flush=True)


def main() -> None:
    started = time.time()
    device = "cuda" if torch.cuda.is_available() else "cpu"
    print(f"device {device}, data {DATA}", flush=True)
    torch.manual_seed(SEED)
    model = SentenceTransformer(BASE_MODEL, device=device)
    model.max_seq_length = MAX_TOKENS

    base = {"dev": evaluate(model, DEV), "test": evaluate(model, TEST)}
    print(f"base dev:  {summary(base['dev'])}", flush=True)

    rows = read_jsonl("train.jsonl")
    train = Dataset.from_dict(
        {  # column order matters: anchor, positive, then the hard negative
            "anchor": [QUERY_PREFIX + row["anchor"] for row in rows],
            "positive": [row["positive"] for row in rows],
            "negative": [row["negative"] for row in rows],
        }
    )
    args = SentenceTransformerTrainingArguments(
        output_dir=str(WORKING / "checkpoints"),
        num_train_epochs=EPOCHS,
        per_device_train_batch_size=BATCH_SIZE,
        learning_rate=LEARNING_RATE,
        warmup_steps=WARMUP_STEPS,
        fp16=device == "cuda",
        batch_sampler=BatchSamplers.NO_DUPLICATES,  # no repeated text inside a batch
        save_strategy="no",
        logging_steps=50,
        seed=SEED,
        report_to="none",
    )
    keep_best = KeepBestOnDev(model)
    trainer = SentenceTransformerTrainer(
        model=model,
        args=args,
        train_dataset=train,
        loss=losses.MultipleNegativesRankingLoss(model),
        callbacks=[keep_best],
    )
    trained = time.time()
    trainer.train()
    training_seconds = time.time() - trained

    tuned_model = SentenceTransformer(str(MODEL_DIR), device=device)
    tuned = {"dev": evaluate(tuned_model, DEV), "test": evaluate(tuned_model, TEST)}
    print(f"tuned dev: {summary(tuned['dev'])}", flush=True)
    print(f"base test:  {summary(base['test'])}", flush=True)
    print(f"tuned test: {summary(tuned['test'])}", flush=True)

    metrics = {
        "baseModel": BASE_MODEL,
        "settings": {
            "epochs": EPOCHS,
            "batchSize": BATCH_SIZE,
            "learningRate": LEARNING_RATE,
            "warmupSteps": WARMUP_STEPS,
            "maxTokens": MAX_TOKENS,
            "seed": SEED,
            "queryPrefix": QUERY_PREFIX,
            "loss": "MultipleNegativesRankingLoss with one sibling hard negative",
        },
        "data": json.loads((DATA / "manifest.json").read_text(encoding="utf-8")),
        "trainingRows": len(rows),
        "base": base,
        "tuned": tuned,
        "devByEpoch": keep_best.history,
        "versions": {
            "torch": torch.__version__,
            "transformers": version("transformers"),
            "sentence-transformers": version("sentence-transformers"),
        },
        "gpu": torch.cuda.get_device_name(0) if device == "cuda" else None,
        "trainingSeconds": round(training_seconds),
        "totalSeconds": round(time.time() - started),
    }
    (WORKING / "metrics.json").write_text(json.dumps(metrics, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()

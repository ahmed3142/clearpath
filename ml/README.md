# ClearPath HS model: training

Fine-tunes a small open embedding model, [`BAAI/bge-small-en-v1.5`](https://huggingface.co/BAAI/bge-small-en-v1.5) (33M parameters, MIT), to match a product description to the right **6-digit tariff subheading**. The app's search then chooses Bangladesh's 8-digit line within that subheading.

## Data

| What | Source | Licence |
|---|---|---|
| 18,254 US customs rulings: a product and its HTS code | [Dayanand314Krishna/cross_rulings_hts_dataset_for_tariffs](https://huggingface.co/datasets/Dayanand314Krishna/cross_rulings_hts_dataset_for_tariffs), pinned revision `0a66ad3` | Apache-2.0 |
| The text the model matches against: one per subheading, 5,612 in all | NBR's First Schedule wording, `backend/app/tariff/data/2026-27/wording.json` | Public tariff |

The first six digits of an HS code are the same worldwide, so US rulings teach Bangladesh's subheadings. Their last digits do not, so the model learns only six.

**Training rows:**
- each row is a product, its subheading's text, and a **sibling** subheading's text from the same heading as the wrong answer;
- rulings that span several subheadings, repeat, or contradict each other are dropped;
- so is any training product that nearly matches (word overlap ≥ 0.7) a dev or test product, or one of our own held-out test products.

**Held-out products.** Our 200 test products never leave this machine. `prepare` reads them from the label sheets only to drop near matches, and writes only counts. The Kaggle dataset holds just the files in `hsmodel.bundle.DATA_FILES`.

**Dev and test** are the rulings' own validation and test splits. The best epoch is chosen on dev; test is scored once per model.

## Run

```bash
cd ml
uv sync
uv run python -m hsmodel.fetch                     # rulings at the pinned revision, into .cache/
uv run python -m hsmodel.prepare --exclude <label sheets>
uv run python -m hsmodel.bundle --user <kaggle-user>

# Kaggle CLI, with your token in ~/.kaggle (never in the repo)
kaggle datasets create -p build/kaggle/dataset     # first time; private by default
kaggle datasets version -p build/kaggle/dataset -m "<what changed>"   # later
kaggle kernels push -p build/kaggle/kernel         # private notebook with a GPU
kaggle kernels status <kaggle-user>/clearpath-hs-train
kaggle kernels output <kaggle-user>/clearpath-hs-train -p build/output

kaggle kernels push -p build/kaggle/export         # CPU notebook; reads the training notebook's output
kaggle kernels output <kaggle-user>/clearpath-hs-export -p build/export-output
```

`kaggle/train.py` runs on Kaggle's GPU. It writes `metrics.json` (base vs tuned model on dev and test, dev after every epoch, settings, versions, timings) and the tuned model.

`kaggle/export.py` turns the tuned model into ONNX for the backend, which then needs neither PyTorch nor a GPU. It writes three versions (full precision; matrix multiplications in int8; every weight in int8) and `export.json`, with each version's closeness to the trained model and its scores. The backend's version is chosen on dev, through the backend itself: see `backend/app/hs/data/MODEL.md`.

## Results (v1)

On 174 US rulings held out for testing, the right subheading is in the top 3 for **56.3%** with our tuned model, against 23.6% for the same model untuned and 21.3% for keyword search. Details, limits and how to reproduce: [`reports/hs-model-v1.md`](reports/hs-model-v1.md). On our own invoice-style products, at 8 digits, it is 46% ([report](../backend/reports/hs-accuracy.json)).

## Checks

```bash
uv run pytest --cov=hsmodel     # 100% coverage; the network fetch is excluded
uv run ruff check . && uv run ruff format --check .
```

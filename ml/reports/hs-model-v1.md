# HS model v1: results

**Run:** 16 Dec 2026 on Kaggle, one Tesla T4, 575 s of training. Library versions: torch 2.11, transformers 5.20.2, sentence-transformers 5.7.0. Full numbers are in [`hs-model-v1-metrics.json`](hs-model-v1-metrics.json).

**Task:** given a product description, rank Bangladesh's 5,612 six-digit subheadings and see where the right one lands.

## Test split: 174 US rulings, scored once per model

| Search | Right subheading in top 1 | In top 3 | In top 10 | Right heading (4 digits) in top 3 | MRR@10 |
|---|---|---|---|---|---|
| Keyword search (`backend/app/hs`, on `main`) | 14.4% | 21.3% | 28.7% | 29.9% | 0.189 |
| bge-small, not tuned | 12.6% | 23.6% | 32.8% | 35.6% | 0.186 |
| **bge-small, tuned (ours)** | **39.1%** | **56.3%** | **70.7%** | **67.8%** | **0.489** |

On the dev split (164 rulings), tuning took top 3 from 21.3% to 58.5%.

## How the training round was chosen

Dev is scored after each of the 3 training rounds (epochs), and the best round on dev is kept.

| Epoch | Dev top 1 | Dev top 3 | Dev top 10 |
|---|---|---|---|
| 1 | 38.4% | 53.0% | 65.2% |
| **2 (kept)** | **43.9%** | **58.5%** | **74.4%** |
| 3 | 43.9% | 57.9% | 75.6% |

## What these numbers do and do not show

- **They are on US customs rulings, not invoices.** A ruling describes a product in a full sentence. An invoice line is short and full of supplier shorthand ("TWS BT5.3 ENC"). **The real test is our frozen 200 invoice-style products, at 8 digits**. Scored once on 20 Dec 2026, on 191 of them: the right code is first for 27% and in the top 3 for 46% ([report](../../backend/reports/hs-accuracy.json)). Nothing here was chosen or tuned on those 200.
- **The model learns 6 digits.** Bangladesh's last two digits are chosen within the subheading in a later step, and that step will be scored at 8 digits too.
- **The keyword search reads less text.** It searches the Operative Tariff's short lines, as the app does today, while both models read the full official wording. So part of the models' lead comes from that richer text, not only from training. The tuned-vs-base comparison has no such difference: same text, same test, and the top 3 goes from 23.6% to 56.3%.
- **Small sets.** 174 products is enough to show a gap this large. It is too few to trust a difference of one or two points.
- **Near neighbours.** About 30% of dev and test rulings share at least half their words with a training ruling: 54 of 164 and 49 of 174. Training rows were dropped only at 70% or more. Products described in new words may score lower.

## In the backend

The backend runs an ONNX export with int8 matrix multiplications (70 MB). We chose it on dev over full precision (133 MB) and every weight in int8 (34 MB), each run through the backend's own search: dev top 3 57.9%, 57.3% and 57.3%; top 1 45.1%, 44.5% and 39.0%. Every weight in int8 lost the most. Dev also chose to give keyword search no weight in the ranking: every weight tried, from 0.02 to 1.0, moved the right code down.

On the test split, scored once after both choices, the backend puts the right subheading in the top 3 for **55.2%** (top 1 37.9%, top 10 69.0%), close to the trained model's 56.3%. It encodes one text at a time: in a batch, int8 lets one line's vector shift with the others. Details: `backend/app/hs/data/MODEL.md`.

## Reproduce

```bash
cd ml
uv run python -m hsmodel.fetch
uv run python -m hsmodel.prepare --exclude <label sheets>
uv run python -m hsmodel.bundle --user <kaggle-user>
# then the kaggle commands in ../README.md
```

The keyword row, from `backend/`:

```bash
uv run python - <<'EOF'
import json, sys
sys.path.insert(0, "../ml")
from hsmodel.metrics import ranking_scores
from app.hs.keyword import KeywordIndex
from app.tariff.store import get_tariff
index = KeywordIndex((line.code, line.description) for line in get_tariff().lines)
rows = [json.loads(line) for line in open("../ml/data/test.jsonl")]
ranked = [list(dict.fromkeys(code[:7] for code in index.search(row["query"], limit=200)))[:10]
          for row in rows]
print(ranking_scores(ranked, [row["subheading"] for row in rows]))
EOF
```

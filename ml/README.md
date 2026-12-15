# ClearPath HS engines

Python 3.12, managed with [uv](https://docs.astral.sh/uv/). No runtime dependencies yet.

```bash
cd ml
uv sync
uv run python -m hs.baseline                                   # run the keyword baseline and score it
uv run python -m hs.keyword_search "PD 20W USB-C FAST CHARGER"  # try one invoice line
uv run python -m hs.score --pred my-engine.jsonl --out report.json  # score any engine
uv run pytest --cov=hs
uv run ruff check . && uv run ruff format --check .
```

## Scoring script

`hs/score.py` grades an engine's top 3 HS suggestions per invoice line against `data/hs-testset.jsonl`.

- **Depths.** A hit counts at four depths: the full 8-digit line, the 6-digit subheading, the 4-digit heading and the 2-digit chapter. A wrong last digit and a wrong chapter are very different mistakes, so the report keeps them apart.
- **Top-1 and top-3.** The app shows three suggestions and the agent confirms one, so top-3 is the number that matters most. Top-1 says how often the preselected suggestion is already right.
- **MRR** (mean reciprocal rank at 8 digits): 1 for a first-place hit, 1/2 for second, 1/3 for third, 0 for a miss.
- **Calibration.** It compares the mean top-1 confidence with how often the top-1 is right, plus the expected calibration error over 5 bins. The confidence badge in the app is only honest if this error is small.
- **Strict input.** An item with no prediction counts as a miss, never as skipped. A suggestion that is not in the 2026-27 tariff counts as wrong and is listed. A malformed file stops the run with the file, line and reason.
- **Reviewed subset.** Each test row says whether a team member has checked its label. The report scores all rows and, separately, the reviewed ones.

Prediction format, one row per test item, best first:

```json
{"id": "sample-03", "candidates": [{"hsCode": "8539.52.00", "confidence": 0.62}, {"hsCode": "9405.11.00", "confidence": 0.21}]}
```

## Keyword search baseline

`hs/keyword_search.py` is BM25 over the tariff's own descriptions (`backend/app/tariff/data/2026-27/tariff.csv`). Each 8-digit line is scored on its own description (weight 1.0), on all descriptions under its 6-digit subheading (0.5), and on all descriptions under its 4-digit heading (0.25). The wider texts help the many lines described only as "Other".

The tokenizer normalises spelling only: case, punctuation, plurals and the abbreviations the tariff itself uses ("Cot." for cotton, "Recond." for reconditioned). It knows no product synonyms. Closing that gap ("fridge" for refrigerator, "earbuds" for headphones) is the job of the retrieval engine this baseline is measured against. Nothing was tuned on the test set.

The confidence is each suggestion's share of the three scores. It is not calibrated.

### Result, 14 Dec 2026

50 test items, none reviewed yet. Full report: [`reports/keyword-baseline.json`](reports/keyword-baseline.json).

| Depth | Top-1 | Top-3 |
|---|---|---|
| Line (8 digits) | 30.0% | 44.0% |
| Subheading (6) | 34.0% | 48.0% |
| Heading (4) | 50.0% | 64.0% |
| Chapter (2) | 68.0% | 82.0% |

MRR 0.36. Mean top-1 confidence 0.37 against a top-1 accuracy of 0.30; calibration error 0.18.

Typical misses: invoice words the tariff does not use ("fridge", "earbuds", "zipper", "diaper"), invoice noise that matches the wrong chapter (model numbers, "R600A"), and words after "Excl." that still count as matches.

## Test set

`data/hs-testset.jsonl`, one invoice line per row. Treat these numbers as provisional:

- **6 rows** are the Round 1 sample consignment, with the codes the app shows. A test checks that they stay in step with `src/lib/sample-data.ts`.
- **44 rows** were drafted with AI assistance (Claude Code) for this set: realistic invoice wording across common Chattogram imports (electronics, machinery, vehicles, textiles and garment inputs, chemicals, pharmaceutical APIs, food, bulk cargo, consumer goods). Each label was picked from the HS heading structure, not by searching the tariff for the invoice's words, and checked against the 2026-27 tariff line.
- **No row is marked reviewed yet.** Before quoting a number, a team member should check each label and set `"reviewed": true`.
- **Small and hand-picked.** 50 rows is enough to compare engines on the same data, not to estimate accuracy on real traffic. Add real invoice lines, labelled from filed Bills of Entry, as soon as we have them.

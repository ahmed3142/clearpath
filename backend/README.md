# ClearPath API

FastAPI, Python 3.12, managed with [uv](https://docs.astral.sh/uv/).

```bash
cd backend
uv sync
uv run uvicorn app.main:app --reload       # http://localhost:8000/docs
uv run pytest --cov=app --cov-fail-under=80
uv run ruff check . && uv run ruff format --check .
```

| Endpoint | What it does |
|---|---|
| `GET /health` | Version and status |
| `POST /v1/duty/calculate` | CD, RD, SD, VAT, AT and AIT for every line of a consignment, and the totals. Send HS codes; add `rates` to a line only to test a "what if" |
| `GET /v1/tariff/{code}` | One tariff line, e.g. `8517.62.30`, with its rates and total tax |
| `POST /v1/permits/check` | The agency permits a consignment needs, line by line. Send each line's HS code and invoice text; list in `onFile` the rule ids whose document the importer already holds |
| `GET /v1/permits/rules` | Every permit rule, with its codes and sources, for review |
| `POST /v1/hs/suggest` | The likeliest HS codes for each invoice line (up to 100 lines), ranked by our own model. Each code comes with its tariff wording, rates, total tax and a plain reason |
| `POST /v1/boe/draft` | The Bill of Entry for a consignment, box by box as on NBR's SAD form, with its taxes, its permits and the checks to clear before filing |

Every response has the same shape: `{ "success": bool, "data": ..., "error": string | null }`.

The duty engine is plain arithmetic in `app/duty/engine.py`, with the legal basis for each tax at the top of the file. `tests/fixtures/mockup_duty.json` holds the figures the Round 1 mockup published; the engine has to reproduce them to the taka.

## Tariff data

`app/tariff/data/2026-27/` is a dated snapshot, loaded into memory at start. It needs no database and works offline.

| File | What it holds | Where it comes from |
|---|---|---|
| `tariff.csv`, `manifest.json` | Every line of the Operative Tariff, as published | `tools.fetch_tariff` |
| `fixed_duties.json` | Customs duties set as taka amounts | `tools.crosscheck_schedule`, from NBR's First Schedule PDFs |
| `wording.json` | Each code's full official wording, from its heading down, for HS search and our HS model | `tools.build_wording`, from the same PDFs |
| `minimum_values.json` | Codes with an NBR minimum customs value | Entered by hand from the SRO |

```bash
uv run python -m tools.fetch_tariff          # refresh after each June budget and mid-year SROs
uv run python -m tools.crosscheck_schedule   # codes and customs duty vs NBR's First Schedule PDFs
uv run python -m tools.build_wording         # full wording per code, after crosscheck_schedule downloads the PDFs
uv run python -m tools.verify_duty           # total tax vs the government calculator, 300 codes
```

The import stops if the table's columns change or if any tariff row cannot be read. The API will not calculate tax for a line with a `manualReason`, and it adds a `valuationNote` where customs may not use the invoice price.

Known limit: a VAT or AIT that is a taka amount but happens to equal a normal percentage would not be noticed, because NBR's schedule PDFs list only customs duty.

## Permit rules

`app/permits/rules/` holds one TOML file per agency, so the rules can be read and checked without reading Python. A rule names the document, its BSW CLP code where one is confirmed, a reason, at least one official `https://` source and the date it was checked. It fires when an invoice line's HS code starts with one of its codes. A condition can also ask for words in the invoice text: a router needs a BTRC permit only if it is wireless.

```toml
[[rules.when]]
hs = ["8517.62.30"]                 # chapter, heading, subheading or full code
words = ["wifi", "wi fi", "wireless"]
words_mean = "wireless (Wi-Fi)"     # shown to the agent when the words are missing
```

Each rule says how sure we are. `required` means the source says so. `check` means the agent must confirm: the source is unsure, or the tariff lines are our own reading of the goods it names. When a line's code matches but the words are missing, the line is also listed as `check`, with the reason.

A condition with `only_with_words = true` covers the reverse case. It lists broad codes, such as a whole chapter, and fires only when the invoice uses the words. So a "WIFI ROUTER" filed under a code the BTRC rule does not name is still listed as `check`, and a wrong code cannot hide the permit. It needs `words` and `confidence = "check"`.

Words are read from the invoice, so they show what the supplier wrote, not what the goods are. "No wifi", "non-wireless" and "w/o bluetooth" do not count. Only English text is matched.

The app will not start if a rule has no source, a code that matches no tariff line, an unknown key or a repeated id. Lines that no rule covers are reported as "none found in the rules we checked": the app never says a permit is not needed.

## HS code suggestions

`POST /v1/hs/suggest` ranks the tariff's 7,446 lines for each invoice line by meaning, using our fine-tuned model. It runs on the CPU, offline, in about 10 ms per short line. `app/hs/data/MODEL.md` says how the model was trained and chosen, what it scores, and its licences.

```json
{ "lines": [{ "lineNo": 1, "description": "Wireless earbuds bluetooth" }], "limit": 3 }
```

The search has two steps. It finds the 10 closest 6-digit subheadings, then ranks the 8-digit lines inside them. Each candidate has its rank and score from our model, and its rank in plain keyword search. Each also has the words the invoice shares with the tariff text, the code's wording, its rates and total tax, and a sentence that puts this together. A code whose duty is not a plain percentage has no rates; its `manualReason` says why.

- **Ranking:** keyword search does not change the order. On the rulings' dev split, any weight given to it moved the right code down (`app/hs/suggest.py`).
- **Scores:** model scores order the codes. They are not probabilities, and the response says so.
- **Measured:** on 191 private invoice-style products, scored once on 20 Dec 2026, the right 8-digit code is first for 27% and in the top 3 for 46% ([report](reports/hs-accuracy.json); how, in the [main README](../README.md#5-finish-and-freeze-the-test-set)). The US rulings test only the 6-digit step. For "WIFI ROUTER AX3000", the model puts the Wi-Fi LAN card and access point line (8517.62.50) above the router line (8517.62.30), and both are shown. An agent confirms every code.

```bash
uv run python -m tools.build_hs_index                    # after changing the model or the tariff wording
uv run python -m tools.score_hs_rulings --split dev      # needs ml/data/ from `python -m hsmodel.prepare`
```

The app will not start if the model or its tokenizer is missing, or if the vectors were built from another model, tokenizer, wording file or encoder setting. It also stops if the vectors, the wording and the tariff list different codes.

## Bill of Entry

`POST /v1/boe/draft` takes the consignment as read from its documents: parties, transport, invoice, L/C, exchange rate, the invoice lines with their HS codes, and the permit documents on file. `tests/fixtures/sample_consignment.json` is a full example. It returns:

- **`draft`**: every box of NBR's SAD form, with the form's own labels. Each box says whether a primary source confirms how to fill it; if not, its note says what it rests on.
- **`checks`**: invoice sum, mass and packages, HS codes in the tariff and confirmed, permits, L/C cover, exchange rate, freight cap, and VAT wording on known lines. Each is `fail`, `confirm`, `warn` or `pass`, with a sentence the agent can act on. The ones that block filing come first.
- **`permits`**: the permit report, as `POST /v1/permits/check` gives it.
- **`totalTaxBdt`**, **`provisional`** and **`readyToFile`**: `readyToFile` is true only when no check fails or waits for the agent.

Taxes come from the duty engine and permits from the permit engine, so each number is worked out in one place. A code the agent has not confirmed is taxed but left out of box 33, and the total is marked provisional. A line with no code, a code outside the tariff or a duty that is not a plain percentage gets no tax, and its item says why. The exchange rate is the agent's: until it is marked as the customs rate, and dated no earlier than the invoice, box 23 is unverified and a check asks for it to be replaced. A line whose duty must be worked out by hand also blocks filing, since the total leaves it out. On the sample consignment the six lines total ৳40,95,437, as in the Round 1 mockup.

## Measuring HS-code search

Finding the right code among 7,446 is the hard part, so we score it. A predictor writes a ranked list of candidate codes for each test product; `tools.score_hs` grades those against the agreed codes and reports how often the right one lands in the top 1, 3, 5 and 10, with mean reciprocal rank, overall and by sector. Only the first 10 guesses count. A predictions file that leaves out a product, or holds anything but a list of 8-digit codes for it, stops the run instead of scoring as misses. Write an empty list for a product with no guess.

The baseline is `tools.hs_baseline`: a plain BM25 keyword search over the tariff's own wording, with no training and no model (`app/hs/keyword.py`). Each line is scored on its own description, plus its 6-digit subheading's at half weight and its 4-digit heading's at a quarter, so lines worded only "Other" can still be found. Both sides drop filler words and plural endings (`app/hs/text.py`); the tariff's short forms ("Com.Sin.Cot.Yarn") are written out on the tariff side only, so an invoice's "PCO CAP" or "BABY COT" is never read as "capacity" or "cotton". It is the "before" the AI search is measured against — supplier descriptions are terse and share few words with the legal text, so it is expected to be weak.

```bash
uv run python -m tools.hs_baseline --test test-set/items.json   # writes reports/hs-predictions.json
uv run python -m tools.score_hs \
    --test test-set/items.json --predictions reports/hs-predictions.json
```

The test answers are labelled by hand and kept private, out of this repo; pass their path with `--test`. Predictions are JSON: `{ "<product id>": ["<hs code>", ...] }`, best guess first.

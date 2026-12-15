"""Build the files the HS model trains and is checked on.

    uv run python -m hsmodel.fetch
    uv run python -m hsmodel.prepare --exclude <label sheets...>

Training rows come from the rulings' training split; dev and test are its validation and
test splits. A training product that matches, or nearly matches, a dev or test product,
or one of our own held-out test products (read from the label sheets given with
--exclude), is dropped. Only counts are written: no held-out text leaves this machine.
"""

import argparse
import json
import random
from datetime import UTC, datetime
from pathlib import Path

from hsmodel.corpus import subheading_texts
from hsmodel.fetch import DATASET, LICENCE, ML, REVISION, RULINGS_DIR
from hsmodel.pairs import drop_overlap, training_rows, unique_rulings
from hsmodel.rulings import read_rulings

WORDING = ML.parent / "backend" / "app" / "tariff" / "data" / "2026-27" / "wording.json"
OUT = ML / "data"
OVERLAP = 0.7  # word overlap (Jaccard) at which two products count as the same
SEED = 42
FIRST_PRODUCT_ROW = 4  # rows 1-3 of a label sheet are the counter and the headers


def sheet_products(path: Path) -> list[str]:
    """The product texts in a label sheet's Products tab (column B)."""
    import openpyxl  # a dev dependency: needed only with --exclude

    sheet = openpyxl.load_workbook(path, read_only=True)["Products"]
    cells = sheet.iter_rows(min_row=FIRST_PRODUCT_ROW, min_col=2, max_col=2, values_only=True)
    return [value for (value,) in cells if isinstance(value, str) and value.strip()]


def _write_jsonl(path: Path, rows: list[dict]) -> None:
    path.write_text(
        "".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows), encoding="utf-8"
    )


def _held_out(path: Path, texts: dict[str, str]) -> tuple[list[dict], dict, list[str]]:
    rulings, skipped = read_rulings(path)
    rows = [
        {"query": ruling.product, "subheading": ruling.subheading}
        for ruling in rulings
        if ruling.subheading in texts
    ]
    counts = {
        "read": len(rulings) + skipped,
        "skippedSeveralSubheadings": skipped,
        "subheadingNotInCorpus": len(rulings) - len(rows),
        "rows": len(rows),
    }
    return rows, counts, [ruling.product for ruling in rulings]


def prepare(
    rulings_dir: Path, wording: Path, out: Path, exclude: list[Path], seed: int, threshold: float
) -> dict:
    """Write corpus, train, dev and test files and a manifest of counts; return it."""
    texts = subheading_texts(json.loads(wording.read_text(encoding="utf-8"))["wording"])
    dev, dev_counts, dev_products = _held_out(rulings_dir / "validation.jsonl", texts)
    test, test_counts, test_products = _held_out(rulings_dir / "test.jsonl", texts)
    held_out = [product for sheet in exclude for product in sheet_products(sheet)]

    rulings, skipped = read_rulings(rulings_dir / "train.jsonl")
    unique, repeats = unique_rulings(rulings)
    apart, near_eval = drop_overlap(unique, dev_products + test_products, threshold)
    kept, near_held_out = drop_overlap(apart, held_out, threshold)
    rows, unknown = training_rows(kept, texts, random.Random(seed))

    out.mkdir(parents=True, exist_ok=True)
    _write_jsonl(out / "corpus.jsonl", [{"subheading": c, "text": t} for c, t in texts.items()])
    _write_jsonl(out / "train.jsonl", rows)
    _write_jsonl(out / "dev.jsonl", dev)
    _write_jsonl(out / "test.jsonl", test)
    manifest = {
        "builtAt": datetime.now(UTC).isoformat(timespec="seconds"),
        "source": {
            "rulings": f"https://huggingface.co/datasets/{DATASET}",
            "revision": REVISION,
            "licence": LICENCE,
            "wording": "NBR First Schedule 2026-27, via backend/tools/build_wording.py",
        },
        "seed": seed,
        "overlapThreshold": threshold,
        "corpus": len(texts),
        "train": {
            "read": len(rulings) + skipped,
            "skippedSeveralSubheadings": skipped,
            "duplicatesOrConflicts": repeats,
            "nearDevOrTest": near_eval,
            "nearHeldOutProducts": near_held_out,
            "subheadingNotInCorpus": unknown,
            "rows": len(rows),
        },
        "dev": dev_counts,
        "test": test_counts,
    }
    (out / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    return manifest


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--rulings", type=Path, default=RULINGS_DIR)
    parser.add_argument("--wording", type=Path, default=WORDING)
    parser.add_argument("--out", type=Path, default=OUT)
    parser.add_argument("--exclude", type=Path, nargs="*", default=[], help="label sheets")
    parser.add_argument("--seed", type=int, default=SEED)
    parser.add_argument("--threshold", type=float, default=OVERLAP)
    args = parser.parse_args(argv)
    manifest = prepare(
        args.rulings, args.wording, args.out, args.exclude, args.seed, args.threshold
    )
    print(
        f"{manifest['train']['rows']} training rows, {manifest['dev']['rows']} dev, "
        f"{manifest['test']['rows']} test, {manifest['corpus']} subheadings -> {args.out}"
    )
    print(json.dumps(manifest["train"], indent=2))


if __name__ == "__main__":
    main()

"""Pack the prepared files for Kaggle: a private dataset and a private GPU notebook.

    uv run python -m hsmodel.bundle --user <kaggle-user>
    kaggle datasets create -p build/kaggle/dataset        # first time; private by default
    kaggle datasets version -p build/kaggle/dataset -m "<what changed>"   # later
    kaggle kernels push -p build/kaggle/kernel

Only the files listed in DATA_FILES are packed, so nothing else in data/ can leak.
"""

import argparse
import json
import re
import shutil
from pathlib import Path

from hsmodel.fetch import ML

DATA_FILES = ("corpus.jsonl", "train.jsonl", "dev.jsonl", "test.jsonl", "manifest.json")
DATASET_SLUG = "clearpath-hs-training"
KERNEL_SLUG = "clearpath-hs-train"
KAGGLE_USER = re.compile(r"^[a-z0-9][a-z0-9_-]{0,49}$")
METRICS = Path(__file__).with_name("metrics.py")
TRAIN_SCRIPT = ML / "kaggle" / "train.py"
OUT = ML / "build" / "kaggle"


def _write_json(path: Path, content: dict) -> None:
    path.write_text(json.dumps(content, indent=2) + "\n", encoding="utf-8")


def build_bundle(data: Path, out: Path, user: str) -> tuple[Path, Path]:
    """Folders ready for `kaggle datasets create` and `kaggle kernels push`."""
    if not KAGGLE_USER.match(user):
        raise SystemExit(f"Not a Kaggle user name: {user!r}")
    missing = [name for name in DATA_FILES if not (data / name).is_file()]
    if missing:
        raise SystemExit(f"Missing from {data}: {', '.join(missing)}. Run hsmodel.prepare first")
    shutil.rmtree(out, ignore_errors=True)
    dataset, kernel = out / "dataset", out / "kernel"
    dataset.mkdir(parents=True)
    kernel.mkdir()
    for name in DATA_FILES:
        shutil.copy2(data / name, dataset / name)
    shutil.copy2(METRICS, dataset / "hs_metrics.py")  # flat: train.py imports it by this name
    _write_json(
        dataset / "dataset-metadata.json",
        {
            "title": "ClearPath HS training data",
            "id": f"{user}/{DATASET_SLUG}",
            "licenses": [{"name": "apache-2.0"}],
        },
    )
    shutil.copy2(TRAIN_SCRIPT, kernel / "train.py")
    _write_json(
        kernel / "kernel-metadata.json",
        {
            "id": f"{user}/{KERNEL_SLUG}",
            "title": "ClearPath HS train",
            "code_file": "train.py",
            "language": "python",
            "kernel_type": "script",
            "is_private": True,
            "enable_gpu": True,
            "enable_internet": True,
            "dataset_sources": [f"{user}/{DATASET_SLUG}"],
            "competition_sources": [],
            "kernel_sources": [],
        },
    )
    return dataset, kernel


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--user", required=True, help="your Kaggle user name")
    parser.add_argument("--data", type=Path, default=ML / "data")
    parser.add_argument("--out", type=Path, default=OUT)
    args = parser.parse_args(argv)
    dataset, kernel = build_bundle(args.data, args.out, args.user)
    print(f"dataset {args.user}/{DATASET_SLUG}: {dataset}")
    print(f"kernel  {args.user}/{KERNEL_SLUG}: {kernel}")


if __name__ == "__main__":
    main()

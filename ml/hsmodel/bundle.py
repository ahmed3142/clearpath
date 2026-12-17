"""Pack the prepared files for Kaggle: a private dataset and a private GPU notebook.

    uv run python -m hsmodel.bundle --user <kaggle-user>
    kaggle datasets create -p build/kaggle/dataset        # first time; private by default
    kaggle datasets version -p build/kaggle/dataset -m "<what changed>"   # later
    kaggle kernels push -p build/kaggle/kernel
    kaggle kernels push -p build/kaggle/export          # after training: ONNX for the backend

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
EXPORT_SLUG = "clearpath-hs-export"
KAGGLE_USER = re.compile(r"^[a-z0-9][a-z0-9_-]{0,49}$")
METRICS = Path(__file__).with_name("metrics.py")
TRAIN_SCRIPT = ML / "kaggle" / "train.py"
EXPORT_SCRIPT = ML / "kaggle" / "export.py"
OUT = ML / "build" / "kaggle"


def _write_json(path: Path, content: dict) -> None:
    path.write_text(json.dumps(content, indent=2) + "\n", encoding="utf-8")


def _kernel(folder: Path, script: Path, metadata: dict) -> None:
    folder.mkdir()
    shutil.copy2(script, folder / script.name)
    _write_json(
        folder / "kernel-metadata.json",
        {
            "code_file": script.name,
            "language": "python",
            "kernel_type": "script",
            "is_private": True,
            "enable_internet": True,
            "competition_sources": [],
            **metadata,
        },
    )


def build_bundle(data: Path, out: Path, user: str) -> tuple[Path, Path, Path]:
    """Folders for `kaggle datasets create` and for the training and export notebooks."""
    if not KAGGLE_USER.match(user):
        raise SystemExit(f"Not a Kaggle user name: {user!r}")
    missing = [name for name in DATA_FILES if not (data / name).is_file()]
    if missing:
        raise SystemExit(f"Missing from {data}: {', '.join(missing)}. Run hsmodel.prepare first")
    shutil.rmtree(out, ignore_errors=True)
    dataset, kernel, export = out / "dataset", out / "kernel", out / "export"
    dataset.mkdir(parents=True)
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
    datasets = [f"{user}/{DATASET_SLUG}"]
    _kernel(
        kernel,
        TRAIN_SCRIPT,
        {
            "id": f"{user}/{KERNEL_SLUG}",
            "title": "ClearPath HS train",
            "enable_gpu": True,
            "dataset_sources": datasets,
            "kernel_sources": [],
        },
    )
    _kernel(
        export,
        EXPORT_SCRIPT,
        {
            "id": f"{user}/{EXPORT_SLUG}",
            "title": "ClearPath HS export",
            "enable_gpu": False,
            "dataset_sources": datasets,
            "kernel_sources": [f"{user}/{KERNEL_SLUG}"],
        },
    )
    return dataset, kernel, export


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--user", required=True, help="your Kaggle user name")
    parser.add_argument("--data", type=Path, default=ML / "data")
    parser.add_argument("--out", type=Path, default=OUT)
    args = parser.parse_args(argv)
    dataset, kernel, export = build_bundle(args.data, args.out, args.user)
    print(f"dataset {args.user}/{DATASET_SLUG}: {dataset}")
    print(f"kernel  {args.user}/{KERNEL_SLUG}: {kernel}")
    print(f"export  {args.user}/{EXPORT_SLUG}: {export}")


if __name__ == "__main__":
    main()

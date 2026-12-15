"""Download the US rulings at a pinned revision, so every run trains on the same data.

uv run python -m hsmodel.fetch
"""

import urllib.request
from pathlib import Path

ML = Path(__file__).resolve().parents[1]
RULINGS_DIR = ML / ".cache" / "rulings"
DATASET = "Dayanand314Krishna/cross_rulings_hts_dataset_for_tariffs"
REVISION = "0a66ad345d3fc9828f362836d86b31e20798513c"
LICENCE = "Apache-2.0"
FILES = ("train.jsonl", "validation.jsonl", "test.jsonl")
URL = "https://huggingface.co/datasets/{dataset}/resolve/{revision}/{name}"
TIMEOUT_SECONDS = 120


def main(dest: Path = RULINGS_DIR) -> None:
    dest.mkdir(parents=True, exist_ok=True)
    for name in FILES:
        url = URL.format(dataset=DATASET, revision=REVISION, name=name)
        with urllib.request.urlopen(url, timeout=TIMEOUT_SECONDS) as response:
            (dest / name).write_bytes(response.read())
        print(f"{name}: {(dest / name).stat().st_size:,} bytes")


if __name__ == "__main__":
    main()

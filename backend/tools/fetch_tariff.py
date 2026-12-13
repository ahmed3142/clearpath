"""Download the full Operative Tariff and save it as a dated snapshot.

    uv run python -m tools.fetch_tariff --fiscal-year 2026-27

One request per chapter with a pause between them: 96 requests, about two minutes.
"""

import argparse
import csv
import hashlib
import json
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter
from datetime import UTC, datetime, timedelta, timezone
from pathlib import Path

from app.tariff.models import TariffLine
from app.tariff.store import CURRENT_YEAR, DATA_DIR, RATE_COLUMNS
from tools.tariff_parser import build_snapshot

SEARCH_URL = "https://bangladeshcustoms.gov.bd/users/search_operative_tariff?description="
CHAPTERS = [f"{n:02d}" for n in range(1, 98) if n != 77]  # 77 is reserved worldwide
PAUSE_SECONDS = 0.6
ATTEMPTS = 3
TIMEOUT_SECONDS = 90
DHAKA = timezone(timedelta(hours=6))


def fetch_bytes(url: str, form: dict[str, str] | None = None) -> bytes:
    """GET, or POST when form fields are given, with retries."""
    body = urllib.parse.urlencode(form).encode() if form else None
    headers = {"User-Agent": "ClearPath-tariff-import/1.0"}
    request = urllib.request.Request(url, data=body, headers=headers)
    for attempt in range(1, ATTEMPTS + 1):
        try:
            with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:
                return response.read()
        except (urllib.error.URLError, TimeoutError) as error:
            if attempt == ATTEMPTS:
                raise
            print(f"  retrying after: {error}", file=sys.stderr)
            time.sleep(attempt * 2)
    raise AssertionError("unreachable")


def fetch(url: str, form: dict[str, str] | None = None) -> str:
    return fetch_bytes(url, form).decode("utf-8", errors="replace")


def fetch_chapters() -> dict[str, str]:
    pages = {}
    for chapter in CHAPTERS:
        pages[chapter] = fetch(SEARCH_URL + chapter)
        print(f"chapter {chapter}", end="\r", flush=True)
        time.sleep(PAUSE_SECONDS)
    return pages


def save(lines: list[TariffLine], pages: dict[str, str], fiscal_year: str, folder: Path) -> None:
    folder.mkdir(parents=True, exist_ok=True)
    with (folder / "tariff.csv").open("w", encoding="utf-8", newline="") as file:
        writer = csv.writer(file, lineterminator="\n")
        writer.writerow(["code", "description", *RATE_COLUMNS])
        for line in lines:
            rates = [format(getattr(line.published, name), "f") for name in RATE_COLUMNS]
            writer.writerow([line.code, line.description, *rates])

    per_chapter = Counter(line.code[:2] for line in lines)
    manifest = {
        "fiscalYear": fiscal_year,
        "fetchedOn": datetime.now(UTC).astimezone(DHAKA).date().isoformat(),
        "source": SEARCH_URL + "<chapter>",
        "lines": len(lines),
        "chapters": {
            chapter: {
                "lines": per_chapter[chapter],
                "pageSha256": hashlib.sha256(page.encode()).hexdigest(),
            }
            for chapter, page in pages.items()
        },
    }
    text = json.dumps(manifest, indent=2) + "\n"
    (folder / "manifest.json").write_text(text, encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--fiscal-year", default=CURRENT_YEAR)
    args = parser.parse_args()

    pages = fetch_chapters()
    lines = build_snapshot(pages)
    folder = DATA_DIR / args.fiscal_year
    save(lines, pages, args.fiscal_year, folder)
    print(f"{len(lines)} lines saved to {folder}")
    print("Now run: uv run python -m tools.crosscheck_schedule")


if __name__ == "__main__":
    main()

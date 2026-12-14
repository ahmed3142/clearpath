"""The tariff lines an HS engine chooses from, read from the backend's dated snapshot."""

import csv
import re
from dataclasses import dataclass
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
FISCAL_YEAR = "2026-27"
TARIFF_CSV = REPO / "backend" / "app" / "tariff" / "data" / FISCAL_YEAR / "tariff.csv"
# NBR's dotted 8-digit format, the same one the duty API takes.
HS_CODE = re.compile(r"[0-9]{4}\.[0-9]{2}\.[0-9]{2}")


@dataclass(frozen=True, slots=True)
class TariffEntry:
    code: str
    description: str

    @property
    def heading(self) -> str:
        """The 4-digit heading, e.g. 8517."""
        return self.code[:4]

    @property
    def subheading(self) -> str:
        """The 6-digit subheading, e.g. 8517.62."""
        return self.code[:7]


def load_tariff(path: Path = TARIFF_CSV) -> list[TariffEntry]:
    with path.open(encoding="utf-8", newline="") as file:
        entries = [TariffEntry(row["code"], row["description"]) for row in csv.DictReader(file)]
    bad = [e.code for e in entries if not HS_CODE.fullmatch(e.code)]
    if bad:
        raise ValueError(f"Not in the 0000.00.00 format: {', '.join(bad[:5])}")
    return entries


def digits(code: str) -> str:
    """8517.62.30 -> 85176230."""
    return code.replace(".", "")

"""The tariff snapshot, loaded once and kept in memory.

About 7,400 lines, so it needs no database and works with the network down. Three files
per fiscal year:

  tariff.csv           every line of the Operative Tariff (tools.fetch_tariff)
  fixed_duties.json    customs duties that are taka amounts (tools.crosscheck_schedule)
  minimum_values.json  codes with an NBR minimum customs value (entered from the SRO)
"""

import csv
import json
from datetime import date
from decimal import Decimal
from functools import lru_cache
from pathlib import Path

from app.duty.engine import TaxRates
from app.errors import InputError
from app.tariff.models import TariffLine

DATA_DIR = Path(__file__).parent / "data"
CURRENT_YEAR = "2026-27"
RATE_COLUMNS = ("cd", "sd", "vat", "ait", "rd", "at")


class TariffStore:
    def __init__(self, lines: list[TariffLine], fiscal_year: str, fetched_on: date) -> None:
        by_code: dict[str, TariffLine] = {}
        for line in lines:
            if by_code.setdefault(line.code, line) is not line:
                raise ValueError(f"{line.code} is in the tariff file twice")
        self._by_code = by_code
        self.fiscal_year = fiscal_year
        self.fetched_on = fetched_on

    def __len__(self) -> int:
        return len(self._by_code)

    def __contains__(self, code: object) -> bool:
        return code in self._by_code

    @property
    def codes(self) -> list[str]:
        return list(self._by_code)

    @property
    def lines(self) -> list[TariffLine]:
        return list(self._by_code.values())

    def get(self, code: str) -> TariffLine:
        line = self._by_code.get(code)
        if line is None:
            raise InputError(f"HS {code} is not in the {self.fiscal_year} tariff")
        return line

    def rates_for(self, code: str) -> TaxRates:
        """Percentages that are safe to calculate with, or a clear refusal."""
        line = self.get(code)
        if line.manual_reason:
            raise InputError(f"HS {code}: {line.manual_reason}")
        return line.published


def read_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def load_tariff(folder: Path) -> TariffStore:
    manifest = read_json(folder / "manifest.json")
    fixed = read_json(folder / "fixed_duties.json")["duties"]
    minimum = read_json(folder / "minimum_values.json")
    with_minimum = tuple(minimum["headings"]) + tuple(minimum["codes"])
    with (folder / "tariff.csv").open(encoding="utf-8", newline="") as file:
        lines = [
            TariffLine(
                code=row["code"],
                description=row["description"],
                published=TaxRates(**{name: Decimal(row[name]) for name in RATE_COLUMNS}),
                fixed_duty=fixed.get(row["code"]),
                has_minimum_value=row["code"].startswith(with_minimum),
            )
            for row in csv.DictReader(file)
        ]
    return TariffStore(lines, manifest["fiscalYear"], date.fromisoformat(manifest["fetchedOn"]))


@lru_cache
def get_tariff() -> TariffStore:
    return load_tariff(DATA_DIR / CURRENT_YEAR)

"""Check our total tax against Bangladesh Customs' own duty calculator.

    uv run python -m tools.verify_duty --sample 300

Picks random HS codes, asks the government calculator for each one's total tax incidence,
and compares. Writes the full result to reports/. Exits with an error on any mismatch.
"""

import argparse
import json
import random
import re
import sys
import time
from datetime import UTC, datetime
from decimal import Decimal
from pathlib import Path

from app.duty.engine import total_tax_incidence
from app.tariff.store import get_tariff
from tools.fetch_tariff import fetch
from tools.tariff_parser import clean

CALCULATOR_URL = "https://bangladeshcustoms.gov.bd/trade_info/duty_calculator?hscode="
REPORT = Path(__file__).parent.parent / "reports" / "duty-verification.json"
TOLERANCE = Decimal("0.01")  # the calculator rounds to two decimals
PAUSE_SECONDS = 0.4


def published_tti(page: str, code: str) -> Decimal | None:
    for row in re.findall(r"<tr[^>]*>(.*?)</tr>", page, flags=re.S | re.I):
        cells = [clean(c) for c in re.findall(r"<td[^>]*>(.*?)</td>", row, flags=re.S | re.I)]
        if len(cells) >= 3 and cells[0] == code.replace(".", ""):
            match = re.match(r"([0-9]+(?:\.[0-9]+)?)\s*%", cells[-1])
            return Decimal(match.group(1)) if match else None
    return None


def agrees(ours: Decimal, theirs: Decimal | None) -> bool:
    return theirs is not None and abs(ours - theirs) <= TOLERANCE


def check(code: str, ours: Decimal) -> dict[str, object]:
    theirs = published_tti(fetch(CALCULATOR_URL + code.replace(".", "")), code)
    time.sleep(PAUSE_SECONDS)
    return {
        "code": code,
        "ours": str(ours),
        "calculator": None if theirs is None else str(theirs),
        "agrees": agrees(ours, theirs),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--sample", type=int, default=300)
    parser.add_argument("--seed", type=int, default=2026)
    args = parser.parse_args()

    tariff = get_tariff()
    automatic = [line for line in tariff.lines if line.manual_reason is None]
    sample = random.Random(args.seed).sample(automatic, args.sample)
    results = []
    for number, line in enumerate(sample, start=1):
        results.append(check(line.code, total_tax_incidence(line.published)))
        if number % 50 == 0:
            print(f"{number} checked, {sum(not r['agrees'] for r in results)} differ", flush=True)

    differing = [r for r in results if not r["agrees"]]
    report = {
        "checkedAt": datetime.now(UTC).isoformat(timespec="seconds"),
        "fiscalYear": tariff.fiscal_year,
        "calculator": CALCULATOR_URL + "<code>",
        "seed": args.seed,
        "sample": len(results),
        "chapters": len({r["code"][:2] for r in results}),
        "agree": len(results) - len(differing),
        "results": results,
    }
    REPORT.parent.mkdir(exist_ok=True)
    REPORT.write_text(json.dumps(report, indent=1) + "\n", encoding="utf-8")
    print(f"{report['agree']} of {report['sample']} agree, across {report['chapters']} chapters")
    for result in differing:
        print("DIFFERS", result)
    if differing:
        sys.exit(1)


if __name__ == "__main__":
    main()

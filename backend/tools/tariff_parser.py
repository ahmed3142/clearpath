"""Turn Bangladesh Customs' Operative Tariff pages into checked tariff lines.

Anything unexpected stops the import. A wrong rate that looks right is worse than no rate.
"""

import html
import re
from decimal import Decimal, InvalidOperation

from app.duty.engine import TaxRates
from app.tariff.models import TariffLine

HEADER = ["HS Code", "Description", "CD", "SD", "VAT", "AIT", "RD", "AT"]
ROW_CELLS = len(HEADER) + 1  # each row ends with an unlabelled link
# Every tariff row links to the duty calculator, so the links say how many rows to expect.
ROW_LINK = "duty_calculator?hscode="


class TariffFormatError(Exception):
    """The source page is not in the shape this importer was written for."""


def clean(cell: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", cell))).strip()


def dotted(code8: str) -> str:
    return f"{code8[:4]}.{code8[4:6]}.{code8[6:]}"


def to_rate(text: str, code: str) -> Decimal:
    try:
        rate = Decimal(text)
    except InvalidOperation as error:
        raise TariffFormatError(f"{code}: {text!r} is not a number") from error
    if not rate.is_finite() or rate < 0:
        raise TariffFormatError(f"{code}: {text!r} is not a usable rate")
    return rate


def parse_row(cells: list[str]) -> TariffLine:
    code8 = cells[0]
    if len(cells) != ROW_CELLS:
        raise TariffFormatError(f"{code8}: expected {ROW_CELLS} cells, found {len(cells)}")
    if not cells[1]:
        raise TariffFormatError(f"{code8}: no description")
    cd, sd, vat, ait, rd, at = (to_rate(text, code8) for text in cells[2:8])
    rates = TaxRates(cd=cd, sd=sd, vat=vat, ait=ait, rd=rd, at=at)
    return TariffLine(dotted(code8), cells[1], rates)


def cells_of(row: str, tag: str) -> list[str]:
    return [clean(c) for c in re.findall(rf"<{tag}[^>]*>(.*?)</{tag}>", row, flags=re.S | re.I)]


def parse_page(page: str) -> list[TariffLine]:
    visible = re.sub(r"<!--.*?-->", "", page, flags=re.S)
    expected = visible.count(ROW_LINK)
    if expected == 0:
        return []
    rows = re.findall(r"<tr[^>]*>(.*?)</tr>", visible, flags=re.S | re.I)
    if HEADER not in [cells_of(row, "th") for row in rows]:
        raise TariffFormatError(f"The tariff table's columns are not {', '.join(HEADER)}")

    data = [cells for row in rows if (cells := cells_of(row, "td"))]
    lines = [parse_row(cells) for cells in data if re.fullmatch(r"[0-9]{8}", cells[0])]
    if len(lines) != expected:
        raise TariffFormatError(
            f"The page has {expected} tariff rows but only {len(lines)} could be read"
        )
    return lines


def build_snapshot(pages: dict[str, str]) -> list[TariffLine]:
    """Combine one page per chapter into a sorted tariff with no gaps or conflicts.

    Searching the site for "85" also returns other chapters' codes that contain 85, so
    each page contributes only its own chapter.
    """
    found: dict[str, TariffLine] = {}
    for chapter, page in pages.items():
        own = [line for line in parse_page(page) if line.code.startswith(chapter)]
        if not own:
            raise TariffFormatError(f"No tariff lines came back for chapter {chapter}")
        for line in own:
            if found.setdefault(line.code, line) != line:
                raise TariffFormatError(f"{line.code} appears twice with different details")
    return [found[code] for code in sorted(found)]

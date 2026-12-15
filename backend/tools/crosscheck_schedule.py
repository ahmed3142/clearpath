"""Compare our tariff with the First Schedule PDFs NBR publishes for the year.

    uv run python -m tools.crosscheck_schedule

Checks two things against an independent official source: that we have the same codes, and
that our customs duty column is right. The second also finds duties that are fixed amounts
in taka, which the Operative Tariff shows as bare numbers, and saves them for the app.

The PDFs are kept in .cache/ so a second run does not download them again. Chapters whose
PDF is missing or unreadable are reported as not checked, never as a match.
"""

import io
import json
import re
import time
import urllib.error
from collections import defaultdict
from datetime import UTC, datetime
from decimal import Decimal
from pathlib import Path

from pypdf import PdfReader
from pypdf.errors import PdfReadError

from app.tariff.store import CURRENT_YEAR, DATA_DIR, get_tariff
from tools.fetch_tariff import PAUSE_SECONDS, fetch, fetch_bytes

BACKEND = Path(__file__).parent.parent
INDEX_URL = (
    "https://nbr.gov.bd/frontend_controllers/taxtypes_controller/tariff_schedule_by_year/eng"
)
REPORT = BACKEND / "reports" / "schedule-crosscheck.json"
CODE = re.compile(r"(?<![0-9.])[0-9]{4}\.[0-9]{2}\.[0-9]{2}(?![0-9])")
# Chapters NBR's list leaves out although the file is on its server, checked by hand. 2026-27
# chapter 63: page 1 says "Chapter 63", and the PDF was made on 7 Jun 2026 at 14:41:06,
# between chapter 62 (14:40:52) and chapter 64 (14:41:24), so it is this year's file.
UNLISTED = {
    "2026-27": {"63": "https://nbr.gov.bd/uploads/tariff_schedule/Chapter_63.pdf"},
}


def chapter_links(index: str) -> dict[str, str]:
    pattern = r"<a[^>]*href=[\"']([^\"']+\.pdf)[\"'][^>]*>\s*Chapter\D*([0-9]{1,2})"
    return {f"{int(n):02d}": url for url, n in re.findall(pattern, index, flags=re.I)}


def with_unlisted(links: dict[str, str], fiscal_year: str) -> dict[str, str]:
    """NBR's links, plus the files we found outside its list that year. NBR's own link wins."""
    return {**UNLISTED.get(fiscal_year, {}), **links}


def codes_in(text: str, chapter: str) -> set[str]:
    return set(read_duties(text, chapter))


def read_duties(text: str, chapter: str) -> dict[str, Decimal | str | None]:
    """Customs duty per code: a percentage, a fixed amount in words, or None if unreadable.

    A row ends with import duty then export duty, e.g. "10% Free" or "BDT 3000 per MT Free".
    """
    found = list(CODE.finditer(text))
    ends = [m.start() for m in found[1:]] + [len(text)] * bool(found)
    duties: dict[str, Decimal | str | None] = {}
    for match, end in zip(found, ends, strict=True):
        if not match.group().startswith(chapter):
            continue
        row = " ".join(text[match.end() : end].split())
        if fixed := re.search(r"BDT ([0-9,.]+) per (.+?) (?:Free|[0-9.]+ ?%)", row, re.I):
            duty = f"BDT {fixed.group(1)} per {fixed.group(2)}"
        elif percent := re.search(r"(Free|[0-9.]+(?= ?%)) ?%? (?:Free|[0-9.]+ ?%)", row):
            duty = Decimal(0) if percent.group(1) == "Free" else Decimal(percent.group(1))
        else:
            duty = None
        duties[match.group()] = duties.get(match.group()) or duty
    return duties


def compare_duty(
    live: dict[str, Decimal], schedule: dict[str, Decimal | str | None]
) -> dict[str, object]:
    """Sort every code by how our customs duty compares with the First Schedule.

    A lower live rate is normal where an SRO gives relief. A higher one is not.
    """
    both = {code: (live[code], duty) for code, duty in schedule.items() if code in live}
    percent = {c: (ours, d) for c, (ours, d) in both.items() if isinstance(d, Decimal)}
    return {
        "same": sum(ours == duty for ours, duty in percent.values()),
        "liveIsLower": {c: f"{o} against {d}" for c, (o, d) in percent.items() if o < d},
        "liveIsHigher": {c: f"{o} against {d}" for c, (o, d) in percent.items() if o > d},
        "fixedAmounts": {c: d for c, (_, d) in both.items() if isinstance(d, str)},
        "unreadable": sorted(c for c, (_, d) in both.items() if d is None),
    }


def compare(
    live: dict[str, set[str]], schedule: dict[str, set[str]], problems: dict[str, str]
) -> dict[str, object]:
    identical, not_checked, differences = [], {}, {}
    for chapter in sorted(live):
        official = schedule.get(chapter, set())
        if not official:
            not_checked[chapter] = problems.get(chapter, "No codes found in the PDF")
        elif official == live[chapter]:
            identical.append(chapter)
        else:
            differences[chapter] = {
                "onlyInLiveTariff": sorted(live[chapter] - official),
                "onlyInSchedule": sorted(official - live[chapter]),
            }
    return {
        "identicalChapters": identical,
        "differences": differences,
        "notChecked": not_checked,
    }


class ScheduleUnavailable(Exception):
    """NBR did not give us a readable PDF for this chapter."""


def pdf_text(chapter: str, url: str | None, cache: Path) -> str:
    file = cache / f"{chapter}.pdf"
    if not file.exists():
        if url is None:
            raise ScheduleUnavailable("Not in NBR's list for this year")
        try:
            content = fetch_bytes(url)
        except (urllib.error.URLError, TimeoutError) as error:
            raise ScheduleUnavailable(f"NBR's server: {error}") from error
        time.sleep(PAUSE_SECONDS)
        if not content.startswith(b"%PDF"):
            raise ScheduleUnavailable("NBR's server sent something that is not a PDF")
        file.write_bytes(content)
    try:
        pages = PdfReader(io.BytesIO(file.read_bytes())).pages
        return "\n".join(page.extract_text() for page in pages)
    except PdfReadError as error:
        raise ScheduleUnavailable(f"Unreadable PDF: {error}") from error


def save(path: Path, content: dict[str, object]) -> None:
    path.parent.mkdir(exist_ok=True)
    path.write_text(json.dumps(content, indent=1) + "\n", encoding="utf-8")


def main() -> None:
    tariff = get_tariff()
    first, last = tariff.fiscal_year.split("-")
    year = f"{first}-{first[:2]}{last}"
    cache = BACKEND / ".cache" / f"schedule-{tariff.fiscal_year}"
    cache.mkdir(parents=True, exist_ok=True)

    listed = chapter_links(fetch(INDEX_URL, {"SelectYear": year}))
    links = with_unlisted(listed, tariff.fiscal_year)
    live: dict[str, set[str]] = defaultdict(set)
    for code in tariff.codes:
        live[code[:2]].add(code)

    duties: dict[str, Decimal | str | None] = {}
    problems: dict[str, str] = {}
    for chapter in sorted(live):
        try:
            duties |= read_duties(pdf_text(chapter, links.get(chapter), cache), chapter)
        except ScheduleUnavailable as problem:
            problems[chapter] = str(problem)
    schedule: dict[str, set[str]] = defaultdict(set)
    for code in duties:
        schedule[code[:2]].add(code)

    codes = compare(live, schedule, problems)
    customs_duty = compare_duty({x.code: x.published.cd for x in tariff.lines}, duties)
    checked_at = datetime.now(UTC).isoformat(timespec="seconds")
    save(
        REPORT,
        {
            "checkedAt": checked_at,
            "fiscalYear": tariff.fiscal_year,
            "source": INDEX_URL,
            "notInNbrList": {ch: url for ch, url in links.items() if ch not in listed},
            "codes": codes,
            "customsDuty": customs_duty,
        },
    )
    save(
        DATA_DIR / CURRENT_YEAR / "fixed_duties.json",
        {
            "note": "Customs duties the First Schedule sets as amounts, not percentages.",
            "source": INDEX_URL,
            "readAt": checked_at,
            "notChecked": sorted(problems),
            "duties": customs_duty["fixedAmounts"],
        },
    )
    print(
        f"Codes: {len(codes['identicalChapters'])} chapters identical, "
        f"{len(codes['differences'])} differ, {len(codes['notChecked'])} not checked"
    )
    print(
        f"Customs duty: {customs_duty['same']} the same, "
        f"{len(customs_duty['liveIsLower'])} lower, {len(customs_duty['liveIsHigher'])} higher, "
        f"{len(customs_duty['fixedAmounts'])} fixed amounts, "
        f"{len(customs_duty['unreadable'])} unreadable"
    )


if __name__ == "__main__":
    main()

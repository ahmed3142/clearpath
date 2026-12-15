"""Full official wording for every tariff code, from NBR's First Schedule PDFs.

    uv run python -m tools.crosscheck_schedule   # downloads the PDFs into .cache/ first
    uv run python -m tools.build_wording

The Operative Tariff gives each code one short line, often just "Other". The First
Schedule gives the legal text as a tree: heading > group > subgroup > line. This tool
reads that tree from the PDFs and writes each code's path from its heading down. HS-code
search and our HS model use it, because "Other" alone says nothing.

Needs pdftotext (poppler), because the tree is read from the page layout. A code the
PDFs lack borrows its parent's wording where the PDFs have the parent, and otherwise
keeps the Operative Tariff's short line. The output lists both kinds.
"""

import json
import re
import shutil
import subprocess
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path

from app.tariff.store import CURRENT_YEAR, DATA_DIR, get_tariff
from tools.crosscheck_schedule import BACKEND, INDEX_URL

OUTPUT = DATA_DIR / CURRENT_YEAR / "wording.json"

# Page furniture: rules, running titles, column headers and their numbers, page numbers.
NOISE = re.compile(
    r"_{6}|Bangladesh Customs Tariff|Statutory|Import Duty|Heading\s+H\.?S"
    r"|^\s*\(\d\)|^\s*\d+\s*$|SUB-CHAPTER"
)
# The unit, import duty and export columns at the end of a line: "u    25%   Free".
RATES = re.compile(
    r"\s{2,}(?:u|kg|Kg|l|m|m2|m3|2u|pa|t|c/k|1000u|g|u\(jeu/pack\)|12u|-)?\s*"
    r"(?:Free|\d+(?:\.\d+)?%|BDT.*)\s+(?:Free|\d+%)?\s*$"
)
# A heading starts at the left margin; "85.17" further right is a wrapped line.
HEADING = re.compile(r"^\s{0,3}(\d\d\.\d\d)\s{2,}(.*)")
# "II. - SETS": a sub-chapter title, which may wrap, between a code and the next heading.
SUB_CHAPTER = re.compile(r"^[IVX]+\s*\.\s*-")
FULL_CODE = re.compile(r"^(\d{4}\.\d\d\.\d\d)\s+(.*)")
CODE = re.compile(r"^(\d{4}\.\d\d\.\d\d)\s*(-*)\s*(.*)")
GROUP = re.compile(r"^(-+)\s*(.*)")


def clean(text: str) -> str:
    """One space between words, no trailing colon or full stop."""
    text = re.sub(r"\s+", " ", text).strip()
    return re.sub(r"\s*:\s*$", "", text).strip(" ;.")


@dataclass
class _Reader:
    """Walks one chapter's lines, remembering the open heading and groups."""

    paths: dict[str, list[str]] = field(default_factory=dict)
    heading: str = ""
    groups: list[tuple[int, str]] = field(default_factory=list)
    # What a wrapped line continues: "heading", "group", or a code.
    current: str | None = None
    heading_code: str | None = None  # a heading that is also a code, like 63.08

    def heading_line(self, rest: str) -> None:
        self.groups = []
        if single := FULL_CODE.match(rest):
            self.heading, self.heading_code = single[2], single[1]
            self.paths[single[1]] = [self.heading]
        else:
            self.heading, self.heading_code = rest, None
        self.current = "heading"

    def code_line(self, code: str, dashes: str, text: str) -> None:
        level = len(dashes) or 1
        self.groups = [group for group in self.groups if group[0] < level]
        self.paths[code] = [self.heading, *(text for _, text in self.groups), text]
        self.current = code

    def group_line(self, dashes: str, text: str) -> None:
        level = len(dashes)
        self.groups = [group for group in self.groups if group[0] < level] + [(level, text)]
        self.current = "group"

    def continuation(self, text: str) -> None:
        if self.current == "heading":
            self.heading = f"{self.heading} {text}"
            if self.heading_code:
                self.paths[self.heading_code] = [self.heading]
        elif self.current == "group":
            level, start = self.groups[-1]
            self.groups[-1] = (level, f"{start} {text}")
        elif self.current is not None:
            path = self.paths[self.current]
            self.paths[self.current] = [*path[:-1], f"{path[-1]} {text}"]

    def read(self, raw: str) -> None:
        if not raw.strip() or NOISE.search(raw):
            return
        line = re.sub(r"\s+", " ", RATES.sub("", raw.rstrip())).strip()
        if heading := HEADING.match(raw):
            self.heading_line(re.sub(r"\s+", " ", RATES.sub("", heading[2])).strip())
        elif SUB_CHAPTER.match(line):
            self.current = None  # drop the title and any wrapped half of it
        elif code := CODE.match(line):
            self.code_line(code[1], code[2], code[3])
        elif group := GROUP.match(line):
            self.group_line(group[1], group[2])
        else:
            self.continuation(line)


def parse_chapter(layout_text: str) -> dict[str, list[str]]:
    """Each code's wording, from the heading down, in one chapter's layout text."""
    reader = _Reader()
    for raw in layout_text.splitlines():
        reader.read(raw)
    return {
        code: [part for part in map(clean, path) if part] for code, path in reader.paths.items()
    }


def fill_gaps(
    parsed: dict[str, list[str]], codes: list[str], short: dict[str, str]
) -> tuple[dict[str, list[str]], list[str], list[str]]:
    """Wording for every code, in tariff order, and which codes the PDFs only partly gave.

    A national split the PDFs lack (8471.49.10) hangs under its subheading's line
    (8471.49.00), or beside a sibling with the same six digits; otherwise it keeps the
    Operative Tariff's short line.
    """
    wording: dict[str, list[str]] = {}
    partly: list[str] = []
    website_only: list[str] = []
    for code in codes:
        if code in parsed:
            wording[code] = parsed[code]
            continue
        subheading = f"{code[:7]}.00"
        siblings = sorted(other for other in parsed if other[:7] == code[:7])
        if subheading in parsed:
            wording[code] = [*parsed[subheading], short[code]]
            partly.append(code)
        elif siblings:
            wording[code] = [*parsed[siblings[0]][:-1], short[code]]
            partly.append(code)
        else:
            wording[code] = [short[code]]
            website_only.append(code)
    return wording, partly, website_only


def layout_text(pdf: Path) -> str:
    result = subprocess.run(
        ["pdftotext", "-layout", str(pdf), "-"], capture_output=True, text=True, check=True
    )
    return result.stdout


def main() -> None:
    if shutil.which("pdftotext") is None:
        raise SystemExit("pdftotext is missing: install poppler (brew install poppler)")
    tariff = get_tariff()
    cache = BACKEND / ".cache" / f"schedule-{tariff.fiscal_year}"
    pdfs = sorted(cache.glob("*.pdf"))
    if not pdfs:
        raise SystemExit(f"No PDFs in {cache}: run tools.crosscheck_schedule first")
    parsed: dict[str, list[str]] = {}
    for pdf in pdfs:
        chapter = pdf.stem
        found = parse_chapter(layout_text(pdf))
        parsed |= {code: path for code, path in found.items() if code.startswith(chapter)}
    short = {line.code: line.description for line in tariff.lines}
    wording, partly, website_only = fill_gaps(parsed, tariff.codes, short)
    content = {
        "note": "Each code's wording from its heading down, from NBR's First Schedule PDFs.",
        "source": INDEX_URL,
        "builtAt": datetime.now(UTC).isoformat(timespec="seconds"),
        "partlyFromOperativeTariff": partly,
        "onlyFromOperativeTariff": website_only,
        "wording": wording,
    }
    OUTPUT.write_text(json.dumps(content, indent=0, ensure_ascii=False) + "\n", encoding="utf-8")
    print(
        f"{len(wording)} codes: {len(wording) - len(partly) - len(website_only)} from the PDFs, "
        f"{len(partly)} partly, {len(website_only)} only from the Operative Tariff"
    )


if __name__ == "__main__":
    main()

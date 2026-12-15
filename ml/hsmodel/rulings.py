"""US customs rulings as (product, 6-digit subheading) pairs.

Source: Dayanand314Krishna/cross_rulings_hts_dataset_for_tariffs on Hugging Face
(Apache-2.0). Each record asks "What is the HTS US Code for <product>?" and answers
"HTS US Code -> 8517.62.0010; ...". The first six digits are international, so they
carry over to Bangladesh's tariff; the US's last four do not.
"""

import json
import re
from dataclasses import dataclass
from pathlib import Path

QUESTION = re.compile(r"^What is the HTS US Code for (.+?)\??\s*$", re.DOTALL)
ANSWER = re.compile(r"HTS US Code\s*->\s*([^\n]*)")
SUBHEADING = re.compile(r"\b(\d{4})\.(\d{2})")


@dataclass(frozen=True)
class Ruling:
    product: str
    subheading: str  # "8517.62"


def parse_record(record: dict) -> Ruling | None:
    """The ruling's product and subheading, or None if it has no single subheading."""
    texts = {message.get("role"): message.get("content", "") for message in record["messages"]}
    question = QUESTION.match(texts.get("user", "").strip())
    answer = ANSWER.search(texts.get("assistant", ""))
    if question is None or answer is None:
        return None
    subheadings = {f"{heading}.{sub}" for heading, sub in SUBHEADING.findall(answer[1])}
    if len(subheadings) != 1:
        return None
    return Ruling(" ".join(question[1].split()), subheadings.pop())


def read_rulings(path: Path) -> tuple[list[Ruling], int]:
    """Every usable ruling in a JSON-lines file, and how many were skipped."""
    rulings: list[Ruling] = []
    skipped = 0
    for line in path.read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        ruling = parse_record(json.loads(line))
        if ruling is None:
            skipped += 1
        else:
            rulings.append(ruling)
    return rulings, skipped

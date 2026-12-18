"""Permit rules: which agency document an import needs, and why.

The rules are plain TOML files in `rules/`, one per agency, so someone who does not write
Python can read, check and extend them. Every rule names its official source and the date
someone last checked it. A rule without a source is refused, and so is a broken one:
the app stops at start-up rather than silently checking fewer rules.

A line rule fires when the invoice line's HS code starts with one of its codes. A
condition can also ask for words in the invoice text ("wifi", "bluetooth"); when the
code matches but the words are missing, the agent is asked to confirm instead. A condition
marked only_with_words works the other way: it lists broad codes, and fires only when the
invoice says the words, so goods given the wrong code still raise the permit.
"""

import re
import tomllib
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import date
from functools import lru_cache
from pathlib import Path
from typing import Literal, cast

from app.tariff.store import get_tariff

RULES_DIR = Path(__file__).parent / "rules"

Confidence = Literal["required", "check"]
Scope = Literal["line", "consignment"]

ID = re.compile(r"[a-z0-9]+(-[a-z0-9]+)*")
# A chapter (85), heading (8517), subheading (8517.62) or full code (8517.62.30).
HS_PREFIX = re.compile(r"[0-9]{2}|[0-9]{4}(\.[0-9]{2}){0,2}")

FILE_KEYS = {"agency", "agency_full", "rules"}
RULE_KEYS = {
    "id",
    "scope",
    "document",
    "clp_code",
    "clp_code_note",
    "confidence",
    "reason",
    "where_to_apply",
    "sources",
    "checked",
    "when",
}
CLAUSE_KEYS = {"hs", "words", "words_mean", "only_with_words", "confidence"}


class RuleError(ValueError):
    """A rule file is wrong. The message names the file and the rule."""


def tokens(text: str) -> tuple[str, ...]:
    """Lower-case words, split on anything that is not a letter or digit."""
    return tuple(re.findall(r"[a-z0-9]+", text.lower()))


@dataclass(frozen=True, slots=True)
class Clause:
    prefixes: tuple[str, ...]  # digits only, e.g. "85176230"
    words: tuple[tuple[str, ...], ...] = ()  # any one of these phrases, as tokens
    words_mean: str | None = None
    confidence: Confidence | None = None  # set only to lower the rule's own confidence
    only_with_words: bool = False  # the codes are broad, so the code alone means nothing

    def matches_code(self, digits: str) -> bool:
        return digits.startswith(self.prefixes)


@dataclass(frozen=True, slots=True)
class Rule:
    id: str
    agency: str
    agency_full: str
    scope: Scope
    document: str
    clp_code: str | None
    clp_code_note: str | None
    confidence: Confidence
    reason: str
    where_to_apply: str
    sources: tuple[str, ...]
    checked: date
    clauses: tuple[Clause, ...]


@dataclass(frozen=True, slots=True)
class RuleBook:
    rules: tuple[Rule, ...]

    @property
    def ids(self) -> frozenset[str]:
        return frozenset(rule.id for rule in self.rules)

    @property
    def agencies(self) -> tuple[str, ...]:
        """Each agency once, in file order."""
        return tuple(dict.fromkeys(rule.agency for rule in self.rules))


def digits(code: str) -> str:
    return code.replace(".", "")


class _Reader:
    """Reads one file's rules, naming the file and rule in every error."""

    def __init__(self, path: Path, known_codes: frozenset[str]) -> None:
        self.path = path
        self.known = known_codes
        self.where = path.name

    def fail(self, message: str) -> RuleError:
        return RuleError(f"{self.where}: {message}")

    def text(self, table: dict, key: str, *, optional: bool = False) -> str | None:
        value = table.get(key)
        if value is None and optional:
            return None
        if not isinstance(value, str) or not value.strip():
            raise self.fail(f"{key} must be non-empty text")
        return value.strip()

    def unknown_keys(self, table: dict, allowed: set[str]) -> None:
        extra = sorted(set(table) - allowed)
        if extra:
            raise self.fail(f"unknown key {', '.join(extra)}")

    def confidence(self, value: object) -> Confidence:
        if value not in ("required", "check"):
            raise self.fail(f'confidence must be "required" or "check", not {value!r}')
        return cast(Confidence, value)

    def prefix(self, code: object) -> str:
        if not isinstance(code, str) or not HS_PREFIX.fullmatch(code):
            raise self.fail(f"{code!r} is not a chapter, heading or HS code like 8517.62.30")
        plain = digits(code)
        if not any(known.startswith(plain) for known in self.known):
            raise self.fail(f"{code} matches no tariff line")
        return plain

    def clause(self, table: object) -> Clause:
        if not isinstance(table, dict):
            raise self.fail("each [[rules.when]] must be a table")
        self.unknown_keys(table, CLAUSE_KEYS)
        codes = table.get("hs")
        if not isinstance(codes, list) or not codes:
            raise self.fail("a condition has no HS code")
        words = table.get("words", [])
        if not isinstance(words, list) or not all(isinstance(w, str) and tokens(w) for w in words):
            raise self.fail("words must be a list of words")
        mean = self.text(table, "words_mean", optional=True)
        if words and mean is None:
            raise self.fail("a condition with words needs words_mean, said in plain words")
        level = table.get("confidence")
        if level is not None and self.confidence(level) != "check":
            raise self.fail("a condition's confidence can only lower the rule's, to \"check\"")
        only_with_words = table.get("only_with_words", False)
        if not isinstance(only_with_words, bool):
            raise self.fail("only_with_words must be true or false")
        if only_with_words and (not words or level != "check"):
            raise self.fail('only_with_words needs words, and confidence = "check"')
        return Clause(
            prefixes=tuple(self.prefix(code) for code in codes),
            words=tuple(tokens(word) for word in words),
            words_mean=mean,
            confidence=level,
            only_with_words=only_with_words,
        )

    def sources(self, value: object) -> tuple[str, ...]:
        if not isinstance(value, list) or not value:
            raise self.fail("no source: every rule must cite the official text it follows")
        if not all(isinstance(url, str) and url.startswith("https://") for url in value):
            raise self.fail("every source must be an https:// link")
        return tuple(value)

    def checked(self, value: object) -> date:
        if isinstance(value, date):
            return value
        try:
            return date.fromisoformat(str(value))
        except ValueError:
            raise self.fail(f"checked must be a date like 2026-12-04, not {value!r}") from None

    def rule(self, table: object, agency: str, agency_full: str) -> Rule:
        if not isinstance(table, dict):
            raise self.fail("each [[rules]] must be a table")
        rule_id = table.get("id")
        if not isinstance(rule_id, str) or not ID.fullmatch(rule_id):
            raise self.fail(f"id must be lower-case words joined by hyphens, not {rule_id!r}")
        self.where = f"{self.path.name}, rule {rule_id}"
        self.unknown_keys(table, RULE_KEYS)
        scope = table.get("scope", "line")
        if scope not in ("line", "consignment"):
            raise self.fail(f'scope must be "line" or "consignment", not {scope!r}')
        clauses = tuple(self.clause(item) for item in table.get("when", []))
        if scope == "line" and not clauses:
            raise self.fail("a line rule has no condition: add [[rules.when]] with hs codes")
        if scope == "consignment" and clauses:
            raise self.fail("a consignment rule covers every line, so it takes no condition")
        clp = table.get("clp_code")
        if clp is not None and not (isinstance(clp, str) and clp.isdigit()):
            raise self.fail('clp_code must be the BSW code as text, like "3803"')
        return Rule(
            id=rule_id,
            agency=agency,
            agency_full=agency_full,
            scope=scope,
            document=self.text(table, "document"),
            clp_code=clp,
            clp_code_note=self.text(table, "clp_code_note", optional=True),
            confidence=self.confidence(table.get("confidence")),
            reason=self.text(table, "reason"),
            where_to_apply=self.text(table, "where_to_apply"),
            sources=self.sources(table.get("sources")),
            checked=self.checked(table.get("checked")),
            clauses=clauses,
        )

    def read(self) -> list[Rule]:
        try:
            data = tomllib.loads(self.path.read_text(encoding="utf-8"))
        except tomllib.TOMLDecodeError as error:
            raise self.fail(f"not valid TOML: {error}") from None
        self.unknown_keys(data, FILE_KEYS)
        agency = self.text(data, "agency")
        agency_full = self.text(data, "agency_full")
        items = data.get("rules")
        if not isinstance(items, list) or not items:
            raise self.fail("no [[rules]] in this file")
        return [self.rule(item, agency, agency_full) for item in items]


def load_rules(folder: Path, known_codes: Iterable[str]) -> RuleBook:
    """Every rule in the folder's *.toml files, checked against the tariff's codes."""
    files = sorted(folder.glob("*.toml"))
    if not files:
        raise RuleError(f"{folder}: no rule files")
    known = frozenset(digits(code) for code in known_codes)
    rules: list[Rule] = []
    seen: set[str] = set()
    for path in files:
        for rule in _Reader(path, known).read():
            if rule.id in seen:
                raise RuleError(f"{path.name}: rule id {rule.id} is used twice")
            seen.add(rule.id)
            rules.append(rule)
    return RuleBook(tuple(rules))


@lru_cache
def get_rules() -> RuleBook:
    return load_rules(RULES_DIR, get_tariff().codes)

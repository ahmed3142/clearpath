"""Which agency permits a consignment needs, from the permit rules. Plain code, no AI.

The engine never says a permit is not needed. Lines that no rule covers get one entry,
"none found in the rules we checked", which the agent still has to confirm.
"""

from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from datetime import date
from typing import Literal

from app.permits.rules import Confidence, Rule, RuleBook, digits, tokens

Status = Literal["missing", "on file", "not required"]
NONE_FOUND = "none-found"
# Lines a required rule only might cover (a code match without the words, or a
# condition the sources are unsure of) are listed under the rule's id plus this.
CONFIRM = "-confirm"
# A word right after one of these does not count: "no wifi", "non-wireless", "w/o bluetooth".
NEGATIONS = frozenset({"no", "not", "non", "without"})


@dataclass(frozen=True, slots=True)
class InvoiceLine:
    line_no: int
    hs_code: str
    description: str = ""


@dataclass(frozen=True, slots=True)
class PermitCheck:
    id: str
    agency: str
    agency_full: str
    document: str
    clp_code: str | None
    clp_code_note: str | None
    lines: tuple[int, ...]
    reason: str
    status: Status
    confidence: Confidence
    where_to_apply: str
    sources: tuple[str, ...]
    checked: date | None
    # Why a line is only "check": "Line 3: applies only if the goods are ...".
    conditions: tuple[str, ...] = ()


@dataclass(frozen=True, slots=True)
class PermitReport:
    checks: tuple[PermitCheck, ...]
    rules_checked: int
    agencies_covered: tuple[str, ...]


@dataclass(frozen=True, slots=True)
class _Hit:
    confidence: Confidence
    condition: str | None = None

    @property
    def rank(self) -> tuple[bool, bool]:
        """Lower is stronger: a plain match beats one with a condition, required beats check."""
        return (self.condition is not None, self.confidence != "required")


def _same_word(word: str, wanted: str) -> bool:
    """WIFI6 and BT5 count as wifi and bt; WIFIX and WIRELESSLY do not."""
    return word == wanted or (word.startswith(wanted) and word[len(wanted) :].isdigit())


def _negated(words: tuple[str, ...], start: int) -> bool:
    before = words[max(0, start - 2) : start]
    return bool(before) and (before[-1] in NEGATIONS or before == ("w", "o"))


def has_phrase(words: tuple[str, ...], phrase: tuple[str, ...]) -> bool:
    """True when the phrase appears in the words, whole, in order and not negated.

    This reads what the invoice says, not what the goods are: a supplier can be wrong.
    """
    size = len(phrase)
    for start in range(len(words) - size + 1):
        window = words[start : start + size]
        if (
            window[:-1] == phrase[:-1]
            and _same_word(window[-1], phrase[-1])
            and not _negated(words, start)
        ):
            return True
    return False


def _assess(rule: Rule, code: str, words: tuple[str, ...]) -> _Hit | None:
    """How strongly one rule covers one invoice line, or None if it does not."""
    best: _Hit | None = None
    for clause in rule.clauses:
        if not clause.matches_code(code):
            continue
        said = any(has_phrase(words, phrase) for phrase in clause.words)
        if clause.only_with_words:
            if not said:
                continue
            hit = _Hit(
                "check",
                f"the invoice says the goods are {clause.words_mean}, but this permit's own "
                "codes do not include this line's code. Check the code and the permit.",
            )
        elif said or not clause.words:
            hit = _Hit(clause.confidence or rule.confidence)
        else:
            hit = _Hit(
                "check",
                f"applies only if the goods are {clause.words_mean}. "
                "The invoice line does not say.",
            )
        if best is None or hit.rank < best.rank:
            best = hit
    return best


def _check(
    rule: Rule,
    lines: Iterable[int],
    confidence: Confidence,
    status: Status,
    conditions: tuple[str, ...] = (),
) -> PermitCheck:
    return PermitCheck(
        id=rule.id if confidence == rule.confidence else rule.id + CONFIRM,
        agency=rule.agency,
        agency_full=rule.agency_full,
        document=rule.document,
        clp_code=rule.clp_code,
        clp_code_note=rule.clp_code_note,
        lines=tuple(sorted(lines)),
        reason=rule.reason,
        status=status,
        confidence=confidence,
        where_to_apply=rule.where_to_apply,
        sources=rule.sources,
        checked=rule.checked,
        conditions=conditions,
    )


def _line_checks(
    rule: Rule, prepared: Sequence[tuple[int, str, tuple[str, ...]]], status: Status
) -> list[PermitCheck]:
    """One check per confidence level the rule reaches on these lines."""
    hits = [(line_no, _assess(rule, code, words)) for line_no, code, words in prepared]
    checks = []
    for level in ("required", "check"):
        members = [(line_no, hit) for line_no, hit in hits if hit and hit.confidence == level]
        if members:
            conditions = tuple(
                f"Line {line_no}: {hit.condition}" for line_no, hit in members if hit.condition
            )
            checks.append(_check(rule, (n for n, _ in members), level, status, conditions))
    return checks


def and_list(names: Sequence[str]) -> str:
    """["a", "b", "c"] -> "a, b and c"."""
    return names[0] if len(names) == 1 else f"{', '.join(names[:-1])} and {names[-1]}"


def base_id(check_id: str) -> str:
    """The rule a check came from: btrc-enlistment-confirm -> btrc-enlistment."""
    return check_id.removesuffix(CONFIRM)


def _none_found(book: RuleBook, line_nos: Sequence[int]) -> PermitCheck:
    line_rules = [rule for rule in book.rules if rule.scope == "line"]
    count = len(line_rules)
    agencies = list(dict.fromkeys(rule.agency for rule in line_rules))
    covers = (
        f"Our rules cover {and_list(agencies)}." if agencies else "Our rules cover no goods yet."
    )
    codes = "this code" if len(line_nos) == 1 else "these codes"
    return PermitCheck(
        id=NONE_FOUND,
        agency="None found",
        agency_full="No agency permit found",
        document="No permit found in the rules we checked",
        clp_code=None,
        clp_code_note=None,
        lines=tuple(line_nos),
        reason=(
            f"None of our {count} permit {'rule' if count == 1 else 'rules'} for goods covers "
            f"{codes}. {covers} An absence cannot be proven, so confirm before filing."
        ),
        status="not required",
        confidence="check",
        where_to_apply="Nothing found to apply for",
        sources=(),
        checked=None,
    )


def check_permits(
    lines: Sequence[InvoiceLine], book: RuleBook, on_file: Iterable[str] = ()
) -> PermitReport:
    """Every permit check for a consignment: line rules, then lines none covers, then
    the documents every Bill of Entry needs. on_file holds the ids of rules, or of checks,
    whose document the importer already has."""
    held = frozenset(base_id(item) for item in on_file)
    prepared = [(line.line_no, digits(line.hs_code), tokens(line.description)) for line in lines]
    by_rule = [
        _line_checks(rule, prepared, "on file" if rule.id in held else "missing")
        for rule in book.rules
        if rule.scope == "line"
    ]
    line_checks = [check for checks in by_rule for check in checks]
    covered = {line_no for check in line_checks for line_no in check.lines}
    uncovered = sorted(line.line_no for line in lines if line.line_no not in covered)
    every_line = [line.line_no for line in lines]
    consignment = [
        _check(rule, every_line, rule.confidence, "on file" if rule.id in held else "missing")
        for rule in book.rules
        if rule.scope == "consignment"
    ]
    none_found = [_none_found(book, uncovered)] if uncovered else []
    return PermitReport(
        checks=(*line_checks, *none_found, *consignment),
        rules_checked=len(book.rules),
        agencies_covered=book.agencies,
    )

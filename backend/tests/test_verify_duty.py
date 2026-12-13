from decimal import Decimal

import pytest

from tools.verify_duty import agrees, published_tti

ROW = (
    "<table><tr><td>{code}</td><td>Hospital Beds</td>"
    "<td>17.88% <a href='#'>For Breakdown of Taxes</a></td></tr></table>"
)


def test_reads_the_total_from_the_calculator_page():
    assert published_tti(ROW.format(code="94029010"), "9402.90.10") == Decimal("17.88")


def test_returns_none_when_the_page_has_no_answer_for_this_code():
    assert published_tti(ROW.format(code="94029010"), "8517.62.30") is None
    assert published_tti("<html></html>", "9402.90.10") is None


@pytest.mark.parametrize(
    ("ours", "theirs", "same"),
    [("17.88", "17.88", True), ("17.88", "17.87", True), ("17.88", "17.86", False)],
)
def test_allows_one_hundredth_for_rounding(ours, theirs, same):
    assert agrees(Decimal(ours), Decimal(theirs)) is same


def test_no_answer_never_counts_as_agreement():
    assert agrees(Decimal("17.88"), None) is False

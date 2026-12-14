"""The committed test set itself: every label is a real tariff line, every row says where
its label came from, and the sample consignment matches what the app shows."""

import re

from hs.score import TEST_SET, load_gold
from hs.tariff import REPO, load_tariff

SAMPLE_DATA = REPO / "src" / "lib" / "sample-data.ts"


def test_every_label_is_a_line_of_the_current_tariff():
    items = load_gold(TEST_SET, {entry.code for entry in load_tariff()})

    assert len(items) >= 50
    assert {item.label_source for item in items} == {"sample-consignment", "drafted"}


def test_sample_consignment_labels_match_the_apps_sample_data():
    app_codes = re.findall(r'^    hsCode: "([0-9.]+)"', SAMPLE_DATA.read_text(), flags=re.M)
    items = load_gold(TEST_SET, {entry.code for entry in load_tariff()})
    sample = [item.hs_code for item in items if item.label_source == "sample-consignment"]

    assert sample == app_codes

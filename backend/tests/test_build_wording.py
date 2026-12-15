from tools.build_wording import clean, fill_gaps, parse_chapter

# Trimmed from `pdftotext -layout` of NBR's First Schedule, chapters 85 and 63 (FY2026-27).
CHAPTER = """
 ______________________________________________________________________________
                         Bangladesh Customs Tariff - 412
 ______________________________________________________________________________
   Heading     H.S.Code      Description                          Unit   Import Duty  Statutory
     (1)          (2)            (3)                               (4)       (5)        (6)
5.-      For the purposes of heading 85.17, the term "smartphones" means telephones
85.17                Telephone sets, including smartphones and other telephones for
                     cellular networks or for other wireless networks; other apparatus.
                     - Telephone sets, including smartphones and other telephones for cellular
                     networks or for other wireless networks :
        8517.11.00   -- Line telephone sets with cordless handsets   u    25%   Free
        8517.13.00   -- Smartphones   u    25%   Free
                     - Other apparatus for transmission or reception of voice, images or other
                     data :
        8517.61.00   -- Base stations   u    10%   Free
                     -- Machines for the reception, conversion and transmission :
 8517.62.30   --- Modem; Ethernet interface card; network switch; hub; router   u    10%   Free
 8517.62.40 --- Grandmaster clock; modulator; multiplexer; optical fibre platform;  u  10%  Free
                     network management system
        8517.69.00   -- Other   u    10%   Free
  412
 63.07                Other made up articles, including dress patterns.
         6307.90.00   - Other   kg   25%   Free
 63.08   6308.00.00   Sets consisting of woven fabric and yarn, whether or not with
                      accessories, put up in packings for retail sale.   kg   25%   Free
"""


def test_reads_each_code_as_a_path_from_heading_to_line():
    paths = parse_chapter(CHAPTER)

    assert paths["8517.62.30"] == [
        "Telephone sets, including smartphones and other telephones for cellular networks "
        "or for other wireless networks; other apparatus",
        "Other apparatus for transmission or reception of voice, images or other data",
        "Machines for the reception, conversion and transmission",
        "Modem; Ethernet interface card; network switch; hub; router",
    ]
    assert paths["8517.13.00"][1:] == [
        "Telephone sets, including smartphones and other telephones for cellular networks "
        "or for other wireless networks",
        "Smartphones",
    ]


def test_a_group_closes_when_a_line_at_its_level_follows():
    paths = parse_chapter(CHAPTER)

    assert paths["8517.61.00"][1:] == [
        "Other apparatus for transmission or reception of voice, images or other data",
        "Base stations",
    ]
    assert paths["8517.69.00"][1:] == [
        "Other apparatus for transmission or reception of voice, images or other data",
        "Other",
    ]


def test_a_line_that_wraps_keeps_its_second_half_and_loses_its_rates():
    paths = parse_chapter(CHAPTER)

    assert paths["8517.62.40"][-1] == (
        "Grandmaster clock; modulator; multiplexer; optical fibre platform; "
        "network management system"
    )
    assert not any("25%" in part or "Free" in part for path in paths.values() for part in path)


def test_reads_indented_headings_and_a_heading_with_a_single_code():
    paths = parse_chapter(CHAPTER)

    assert paths["6307.90.00"] == ["Other made up articles, including dress patterns", "Other"]
    assert paths["6308.00.00"] == [
        "Sets consisting of woven fabric and yarn, whether or not with accessories, "
        "put up in packings for retail sale"
    ]


def test_page_furniture_and_chapter_notes_are_not_read_as_wording():
    paths = parse_chapter(CHAPTER)

    assert set(paths) == {
        "8517.11.00",
        "8517.13.00",
        "8517.61.00",
        "8517.62.30",
        "8517.62.40",
        "8517.69.00",
        "6307.90.00",
        "6308.00.00",
    }


# Chapters 94 and 71: a wrapped line that starts with a heading number, and sub-chapter
# titles (one of them wrapped) between a code and the next heading.
BREAKS = """
94.03                        Other furniture and parts thereof.
            9403.10.00        - Metal furniture of a kind used in offices          kg   25%   Free
                              - Other metal furniture :
    9403.20.10   --- Furniture specially designed to receive apparatus of heading 84.71 and
                              85.17                                                kg    5%   Free
        9403.20.20   --- Racks of a kind used in the pharmaceutical laboratory    kg   25%   Free
 71.04                Synthetic or reconstructed precious or semi-precious stones.
         7104.90.00   - Other                                                     kg   10%   Free
                                I. - NATURAL OR CULTURED PEARLS AND PRECIOUS OR SEMI-
                                     PRECIOUS STONES
                                                     II. - SETS
 71.06                Silver, unwrought or in semi-manufactured forms.
         7106.10.00   - Powder                                                    kg   10%   Free
"""


def test_a_wrapped_line_starting_with_a_heading_number_stays_with_its_code():
    paths = parse_chapter(BREAKS)

    assert paths["9403.20.10"][-1] == (
        "Furniture specially designed to receive apparatus of heading 84.71 and 85.17"
    )
    assert paths["9403.20.20"] == [
        "Other furniture and parts thereof",
        "Other metal furniture",
        "Racks of a kind used in the pharmaceutical laboratory",
    ]


def test_sub_chapter_titles_are_not_read_as_wording():
    paths = parse_chapter(BREAKS)

    assert paths["7104.90.00"] == [
        "Synthetic or reconstructed precious or semi-precious stones",
        "Other",
    ]
    assert paths["7106.10.00"] == ["Silver, unwrought or in semi-manufactured forms", "Powder"]


def test_clean_drops_trailing_colons_and_full_stops():
    assert clean("  Other apparatus  for data :  ") == "Other apparatus for data"
    assert clean("Sets for retail sale.") == "Sets for retail sale"


def test_codes_missing_from_the_pdfs_borrow_their_parents_wording():
    parsed = {
        "8471.49.00": ["Automatic data processing machines", "Other, presented as systems"],
        "8471.60.10": ["Automatic data processing machines", "Input units", "Keyboard"],
    }
    codes = ["8471.49.00", "8471.49.10", "8471.60.20", "9999.10.00"]
    short = {"8471.49.10": "Desktop systems", "8471.60.20": "Mouse", "9999.10.00": "Widgets"}

    wording, partly, website_only = fill_gaps(parsed, codes, short)

    assert wording["8471.49.10"] == [
        "Automatic data processing machines",
        "Other, presented as systems",
        "Desktop systems",
    ]
    assert wording["8471.60.20"] == ["Automatic data processing machines", "Input units", "Mouse"]
    assert wording["9999.10.00"] == ["Widgets"]
    assert partly == ["8471.49.10", "8471.60.20"]
    assert website_only == ["9999.10.00"]
    assert list(wording) == codes

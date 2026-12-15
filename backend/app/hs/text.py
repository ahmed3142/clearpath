"""Words for keyword search, cut from the tariff's wording and from invoice text.

Both sides are lower-cased, split into words, stripped of filler words and of plural endings,
so "TYRES" on an invoice meets "Tyre" in the tariff. Only the tariff side has its short forms
written out ("Com.Sin.Cot.Yarn" is combed single cotton yarn), because those abbreviations are
the tariff's own house style. On an invoice the same letters usually mean something else: a
"28MM PCO CAP" is a bottle cap, not a capacity, and a "BABY COT" is a bed, not cotton.

Product synonyms ("earbuds" for "headphones") are left out on purpose. Bridging that gap is
the job of the AI search this baseline is measured against.
"""

import re
from collections.abc import Iterable

# Filler words, and the tariff's ways of writing "other", "excluding" and "including". They
# say nothing about which line a product belongs to.
_FILLER = (
    "a an and as at be by for from in into is it its of on or per the to up upto w with "
    "whether nes etc other oth kind kinds used type types not than excl exl exc exlc exclu "
    "excluding incl inc incld inclu including ex"
)
STOPWORDS = frozenset(_FILLER.split())

# Abbreviations in the Operative Tariff's short descriptions, read off the tariff itself (each
# appears at least five times). Ambiguous ones such as "comp" and "rec" are left as they are.
ABBREVIATIONS = {
    "appa": "apparatus",
    "arti": "article",
    "cap": "capacity",
    "capa": "capacity",
    "chem": "chemical",
    "comb": "combed",
    "com": "combed",
    "cont": "containing",
    "cot": "cotton",
    "ctrl": "control",
    "dev": "device",
    "elec": "electric",
    "eng": "engine",
    "equp": "equipment",
    "essen": "essential",
    "fab": "fabric",
    "fbrcs": "fabric",
    "fib": "fibre",
    "froz": "frozen",
    "ind": "industrial",
    "manf": "manufacture",
    "manu": "manufacture",
    "mat": "material",
    "prod": "product",
    "recon": "reconditioned",
    "recond": "reconditioned",
    "reg": "registered",
    "regi": "registered",
    "sin": "single",
    "spp": "species",
    "stn": "station",
    "syn": "synthetic",
    "tex": "textile",
    "trnsmsn": "transmission",
    "veg": "vegetable",
    "vehi": "vehicle",
}

WORD = re.compile(r"[a-z0-9]+")


def stem(word: str) -> str:
    """A light plural strip, so "tyres" finds "tyre" and "batteries" finds "battery"."""
    if len(word) > 4 and word.endswith("ies"):
        return word[:-3] + "y"
    if len(word) > 4 and word.endswith(("ses", "xes", "zes", "ches", "shes")):
        return word[:-2]
    if len(word) > 3 and word.endswith("s") and not word.endswith(("ss", "us", "is")):
        return word[:-1]
    return word


def _raw_words(text: str) -> list[str]:
    """Lower-cased words of two or more characters. Ones with no letter (12, 220, 2.5) go."""
    return [
        word
        for word in WORD.findall(text.lower())
        if len(word) > 1 and any(char.isalpha() for char in word)
    ]


def _searchable(words: Iterable[str]) -> list[str]:
    return [stem(word) for word in words if word not in STOPWORDS]


def tariff_words(text: str) -> list[str]:
    """Searchable words of a tariff description, with the tariff's short forms written out."""
    return _searchable(ABBREVIATIONS.get(word, word) for word in _raw_words(text))


def invoice_words(text: str) -> list[str]:
    """Searchable words of an invoice line. Short forms are kept as written."""
    return _searchable(_raw_words(text))

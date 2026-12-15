"""Words for keyword search, cut the same way from tariff text and from invoice text.

Only spelling is normalised here: case, punctuation, plurals and the tariff's own
abbreviations. Product synonyms ("earbuds" for "headphones") are left out on purpose.
Bridging that gap is the job of the retrieval engine this baseline is measured against.
"""

import re

STOPWORDS = frozenset(
    [
        "a",
        "an",
        "and",
        "as",
        "at",
        "be",
        "by",
        "for",
        "from",
        "in",
        "into",
        "is",
        "it",
        "its",
        "of",
        "on",
        "or",
        "per",
        "the",
        "to",
        "up",
        "upto",
        "w",
        "with",
        "whether",
        "nes",
        "etc",
        "other",
        "oth",
        "kind",
        "kinds",
        "used",
        "type",
        "types",
        "not",
        "than",
        "excl",
        "exl",
        "exc",
        "exlc",
        "exclu",
        "excluding",
        "incl",
        "inc",
        "incld",
        "inclu",
        "including",
        "ex",
    ]
)

# Abbreviations in the Operative Tariff's short descriptions, read off the data
# (each appears at least five times). Ambiguous ones such as "comp" and "rec" are left as is.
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


def tokens(text: str) -> list[str]:
    """Searchable words. Words with no letter in them (12, 220, 2.5) are dropped."""
    found = []
    for word in WORD.findall(text.lower()):
        if len(word) < 2 or not any(ch.isalpha() for ch in word):
            continue
        word = ABBREVIATIONS.get(word, word)
        if word in STOPWORDS:
            continue
        found.append(stem(word))
    return found

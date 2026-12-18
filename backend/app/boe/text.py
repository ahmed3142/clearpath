"""Numbers and names as the Bill of Entry and its checks write them."""

from datetime import date
from decimal import ROUND_HALF_UP, Context, Decimal

# Countries ClearPath's importers most often buy from, and Bangladesh. Others show their code.
COUNTRIES = {
    "AE": "United Arab Emirates",
    "BD": "Bangladesh",
    "CN": "China",
    "DE": "Germany",
    "GB": "United Kingdom",
    "HK": "Hong Kong",
    "ID": "Indonesia",
    "IN": "India",
    "IT": "Italy",
    "JP": "Japan",
    "KR": "South Korea",
    "MY": "Malaysia",
    "PK": "Pakistan",
    "SG": "Singapore",
    "TH": "Thailand",
    "TR": "Turkey",
    "TW": "Taiwan",
    "US": "United States",
    "VN": "Vietnam",
}


def country(code: str) -> str:
    return COUNTRIES.get(code, code)


def amount(value: Decimal | int, decimals: int = 2) -> str:
    """Western grouping, as keyed into ASYCUDA World: 2208422 -> "2,208,422.00"."""
    step = Decimal(1).scaleb(-decimals)
    value = Decimal(value)
    # Python's usual 28 digits are not enough for every product of two numbers on an invoice.
    exact = Context(prec=max(28, value.adjusted() + decimals + 2))
    return f"{value.quantize(step, ROUND_HALF_UP, exact):,}"


def lakh(taka: int) -> str:
    """Bangladeshi grouping with the taka sign: 364390 -> "৳3,64,390"."""
    digits = str(abs(taka))
    head, tail = digits[:-3], digits[-3:]
    pairs = [head[max(0, end - 2) : end] for end in range(len(head), 0, -2)][::-1]
    grouped = ",".join([*pairs, tail]) if head else tail
    return f"{'-' if taka < 0 else ''}৳{grouped}"


def percent(value: Decimal) -> str:
    return f"{value.quantize(Decimal('0.01'), ROUND_HALF_UP)}%"


def day(value: date) -> str:
    """2 Dec 2026."""
    return f"{value.day} {value:%b %Y}"


def numbered(value: date) -> str:
    """12-11-2026, as Box 44 writes the invoice date."""
    return f"{value:%d-%m-%Y}"


def sentence(text: str) -> str:
    """Ends text with a full stop unless it already has one."""
    return text if text.endswith(".") else f"{text}."

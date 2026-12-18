"""Country names as invoices print them, and their two-letter ISO 3166 codes.

Covers the countries that export goods in any volume. A name that is not here is left as not
read by the local reader, and flagged as not found when another reader gives its code.
"""

NAMES = {
    "AE": "United Arab Emirates|UAE",
    "AR": "Argentina",
    "AT": "Austria",
    "AU": "Australia",
    "BD": "Bangladesh",
    "BE": "Belgium",
    "BG": "Bulgaria",
    "BH": "Bahrain",
    "BR": "Brazil",
    "BT": "Bhutan",
    "BY": "Belarus",
    "CA": "Canada",
    "CH": "Switzerland",
    "CI": "Ivory Coast|Cote d'Ivoire|Côte d'Ivoire",
    "CL": "Chile",
    "CN": "China|PRC|PR China|People's Republic of China|Mainland China",
    "CO": "Colombia",
    "CZ": "Czechia|Czech Republic",
    "DE": "Germany",
    "DK": "Denmark",
    "EC": "Ecuador",
    "EE": "Estonia",
    "EG": "Egypt",
    "ES": "Spain",
    "ET": "Ethiopia",
    "FI": "Finland",
    "FR": "France",
    "GB": "United Kingdom|UK|Great Britain|England",
    "GH": "Ghana",
    "GR": "Greece",
    "HK": "Hong Kong",
    "HR": "Croatia",
    "HU": "Hungary",
    "ID": "Indonesia",
    "IE": "Ireland",
    "IL": "Israel",
    "IN": "India",
    "IR": "Iran",
    "IT": "Italy",
    "JO": "Jordan",
    "JP": "Japan",
    "KE": "Kenya",
    "KH": "Cambodia",
    "KR": "South Korea|Korea|Republic of Korea|Korea Republic",
    "KW": "Kuwait",
    "KZ": "Kazakhstan",
    "LA": "Laos|Lao PDR",
    "LB": "Lebanon",
    "LK": "Sri Lanka",
    "LT": "Lithuania",
    "LU": "Luxembourg",
    "LV": "Latvia",
    "MA": "Morocco",
    "MM": "Myanmar",
    "MO": "Macau|Macao",
    "MV": "Maldives",
    "MX": "Mexico",
    "MY": "Malaysia",
    "NG": "Nigeria",
    "NL": "Netherlands|Holland",
    "NO": "Norway",
    "NP": "Nepal",
    "NZ": "New Zealand",
    "OM": "Oman",
    "PE": "Peru",
    "PH": "Philippines",
    "PK": "Pakistan",
    "PL": "Poland",
    "PT": "Portugal",
    "QA": "Qatar",
    "RO": "Romania",
    "RS": "Serbia",
    "RU": "Russia|Russian Federation",
    "SA": "Saudi Arabia|KSA",
    "SE": "Sweden",
    "SG": "Singapore",
    "SI": "Slovenia",
    "SK": "Slovakia",
    "TH": "Thailand",
    "TN": "Tunisia",
    "TR": "Turkey|Türkiye|Turkiye",
    "TW": "Taiwan|Taiwan ROC",
    "TZ": "Tanzania",
    "UA": "Ukraine",
    "US": "United States|USA|United States of America",
    "UY": "Uruguay",
    "UZ": "Uzbekistan",
    "VN": "Vietnam|Viet Nam",
    "ZA": "South Africa",
}


def key(text: str) -> str:
    """Letters only, so "P.R. China" and "PR CHINA" are the same name."""
    return "".join(letter for letter in text.upper() if letter.isalpha())


CODES = {key(name): code for code, names in NAMES.items() for name in names.split("|")}


def country_code(text: str) -> str | None:
    """CN for "CHINA", "Made in China" or "CN". None for anything that is not one country."""
    name = key(text).removeprefix("MADEIN").removeprefix("PRODUCTOF")
    return name if name in NAMES else CODES.get(name)

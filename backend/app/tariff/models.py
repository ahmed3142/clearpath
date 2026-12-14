"""One line of the National Board of Revenue's Operative Tariff."""

import re
from dataclasses import dataclass
from decimal import Decimal

from app.duty.engine import TaxRates


def _slabs(text: str) -> frozenset[Decimal]:
    return frozenset(Decimal(value) for value in text.split())


# Percentages NBR uses. CD and SD slabs: "Duty Rate Restructure 2026-2027". The other four
# have no published slab list, so these are the only percentages the tariff carries.
PERCENT_SLABS = {
    "CD": _slabs("0 1 3 5 6 10 15 25"),
    "SD": _slabs("0 10 20 30 40 45 60 100 150 200 250 300 350 500"),
    "VAT": _slabs("0 15"),
    "AIT": _slabs("0 1 2 3 5 20"),
    "RD": _slabs("0 5 10 15 20 25"),
    "AT": _slabs("0 7.5"),
}

MINIMUM_VALUE_NOTE = (
    "NBR sets a minimum customs value for some goods under this code (SRO 189-Ain/2026/44). "
    "If the invoice price is lower, tax is charged on the minimum. Check before filing."
)
TARIFF_VALUE_NOTE = (
    'The tariff marks this line "TV" (tariff value), so customs may tax a set value instead '
    "of the invoice price. Confirm the value before filing."
)


@dataclass(frozen=True, slots=True)
class TariffLine:
    code: str
    description: str
    # The six columns exactly as published. Not always percentages: see manual_reason.
    published: TaxRates
    # Customs duty as the First Schedule words it when it is a fixed amount, such as
    # "BDT 25.00 per ml". The Operative Tariff shows only "25" for that line.
    fixed_duty: str | None = None
    has_minimum_value: bool = False

    @property
    def manual_reason(self) -> str | None:
        """Why the app must not calculate this line's tax, or None if it may.

        Worked out from the numbers every time, so no data file can switch it off.
        """
        if self.fixed_duty:
            return (
                f"Customs duty is {self.fixed_duty}, not a percentage. "
                "Work out this line's tax by hand."
            )
        odd = [
            f"{name} {value.normalize():f}"
            for name, slabs in PERCENT_SLABS.items()
            if (value := getattr(self.published, name.lower())) not in slabs
        ]
        if not odd:
            return None
        verb = "are not percentages" if len(odd) > 1 else "is not a percentage"
        return (
            f"{' and '.join(odd)} {verb} NBR normally uses, and may be a fixed amount in "
            "taka. Work out this line's tax by hand."
        )

    @property
    def valuation_note(self) -> str | None:
        """Set when customs may tax a value other than the invoice price."""
        if self.has_minimum_value:
            return MINIMUM_VALUE_NOTE
        # The marker closes the description ("Sunglasses, TV"). Anywhere else, "TV" is
        # a television ("Metal frames for LCD/LED TV panel").
        if re.search(r"\bTV\s*$", self.description):
            return TARIFF_VALUE_NOTE
        return None

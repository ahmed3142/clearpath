"""The ten made-up invoices behind eval/documents/: the one source for pages and answers.

Every seller, buyer, bank and number here is invented. Values are typed as they should be read:
plain numbers, ISO dates, and None for a field the page does not print. The totals are typed too,
not added up, so an invoice whose total is wrong says so here and in its `issues`.
"""

from dataclasses import dataclass, field
from decimal import Decimal
from typing import Any, Literal

Kind = Literal["clean", "scan", "photo"]


@dataclass(frozen=True, slots=True)
class Line:
    text: str
    quantity: str
    unit: str
    price: str
    value: str
    origin: str | None = None  # two-letter ISO code
    net: str | None = None
    gross: str | None = None
    cartons: str | None = None
    carton_nos: str | None = None


@dataclass(frozen=True, slots=True)
class Invoice:
    name: str
    kind: Kind
    seller: tuple[str, ...]
    buyer: tuple[str, ...]
    number: str
    lines: tuple[Line, ...]
    date: str | None = None
    incoterm: str | None = None
    place: str | None = None
    fob: str | None = None
    freight: str | None = None
    insurance: str | None = None
    cif: str | None = None
    issues: tuple[str, ...] = field(default=())

    @property
    def file(self) -> str:
        return f"{self.name}.{'jpg' if self.kind == 'photo' else 'pdf'}"


def _number(value: str | None) -> int | float | None:
    if value is None:
        return None
    number = Decimal(value)
    return int(number) if number == number.to_integral_value() else float(number)


def expected(invoice: Invoice) -> dict[str, Any]:
    """The right answers, in the shape of expected/<name>.json."""
    return {
        "kind": invoice.kind,
        "file": invoice.file,
        "header": {
            "number": invoice.number,
            "date": invoice.date,
            "incoterm": invoice.incoterm,
            "namedPlace": invoice.place,
            "currency": "USD",
            "fobTotalUsd": _number(invoice.fob),
            "freightUsd": _number(invoice.freight),
            "insuranceUsd": _number(invoice.insurance),
            "cifTotalUsd": _number(invoice.cif),
        },
        "lines": [
            {
                "lineNo": line_no,
                "rawText": line.text,
                "quantity": _number(line.quantity),
                "unit": line.unit,
                "unitPriceUsd": _number(line.price),
                "lineValueUsd": _number(line.value),
                "countryOfOrigin": line.origin,
                "netKg": _number(line.net),
                "grossKg": _number(line.gross),
                "cartons": _number(line.cartons),
                "cartonNos": line.carton_nos,
            }
            for line_no, line in enumerate(invoice.lines, start=1)
        ],
        "expectedIssues": list(invoice.issues),
    }


def _vietnam(text: str, quantity: str, unit: str, price: str, value: str) -> Line:
    return Line(text, quantity, unit, price, value, "VN")


INVOICES: tuple[Invoice, ...] = (
    # Every field printed, and everything adds up.
    Invoice(
        name="clean-01-router-earbuds",
        kind="clean",
        seller=(
            "Lantern Quay Electronics Co., Ltd.",
            "Unit 7, Block C, Heron Industrial Park, Shenzhen, China",
        ),
        buyer=("Kingshuk Bazaar Imports Ltd.", "41 Shapla Lane, Dhaka, Bangladesh"),
        number="LQE-26-01187",
        date="2026-11-05",
        incoterm="CIF",
        place="Chattogram",
        fob="44425.00",
        freight="1860.00",
        insurance="231.50",
        cif="46516.50",
        lines=(
            Line(
                "Wi-Fi 6 router AX1800 dual band, 4 antennas, gigabit ports",
                *("1200", "PCS", "14.85", "17820.00", "CN"),
                *("540.00", "648.00", "60", "1-60"),
            ),
            Line(
                "Bluetooth 5.3 earbuds with charging case, black",
                *("2400", "PCS", "6.20", "14880.00", "CN"),
                *("144.00", "192.50", "24", "61-84"),
            ),
            Line(
                "USB-C wall charger 20W PD, UK plug",
                *("3000", "PCS", "3.45", "10350.00", "CN"),
                *("210.00", "262.50", "30", "85-114"),
            ),
            Line(
                "Desk cable organiser, silicone, 5 slots",
                *("500", "SET", "2.75", "1375.00", "CN"),
                *("45.00", "52.80", "5", "115-119"),
            ),
        ),
    ),
    # Two pages, with a carried-forward subtotal that is not a line. Origin is one statement.
    Invoice(
        name="clean-02-two-pages",
        kind="clean",
        seller=(
            "Nine Kites Household Export JSC",
            "Lot 12, Bamboo Bridge Industrial Zone, Haiphong, Vietnam",
        ),
        buyer=("Doyel Home & Living Ltd.", "8 Jarul Road, Chattogram, Bangladesh"),
        number="NK/EXP/2026/0442",
        date="2026-11-12",
        incoterm="FOB",
        place="Haiphong",
        fob="41985.50",
        lines=(
            _vietnam("Ceramic coffee mug 330 ml, white", "1200", "PCS", "1.35", "1620.00"),
            _vietnam("Bamboo chopping board 38 x 28 cm", "800", "PCS", "2.10", "1680.00"),
            _vietnam("Stainless steel cutlery, 24 pieces", "300", "SET", "6.75", "2025.00"),
            _vietnam("Plastic storage box with lid, 20 L", "450", "PCS", "3.20", "1440.00"),
            _vietnam("Wooden clothes hanger, natural", "2500", "PCS", "0.42", "1050.00"),
            _vietnam("Dish drying cloth, cotton, 40 x 60 cm", "960", "PCS", "1.18", "1132.80"),
            _vietnam("Facial tissue, 36 boxes per carton", "150", "CTN", "14.50", "2175.00"),
            _vietnam("Wall clock, round, 30 cm, quartz", "700", "PCS", "2.85", "1995.00"),
            _vietnam("Glass spice jar 100 ml, metal lid", "1800", "PCS", "0.66", "1188.00"),
            _vietnam("Mixing bowls, stainless steel, set of 5", "220", "SET", "9.90", "2178.00"),
            _vietnam("Laundry basket, folding, grey", "640", "PCS", "1.75", "1120.00"),
            _vietnam("Drinking glass 250 ml, clear", "500", "DOZ", "4.40", "2200.00"),
            _vietnam("Door mat, coir, 40 x 60 cm", "350", "PCS", "5.15", "1802.50"),
            _vietnam("Silicone baking spatula, red", "1000", "PCS", "0.88", "880.00"),
            _vietnam("Non-stick frying pans, 20/24/28 cm", "90", "SET", "22.00", "1980.00"),
            _vietnam("Picture frame A4, black", "1400", "PCS", "1.05", "1470.00"),
            _vietnam("Paper napkin 33 cm, 50 packs per carton", "260", "CTN", "7.30", "1898.00"),
            _vietnam("Folding umbrella, 8 ribs, navy", "420", "PCS", "3.95", "1659.00"),
            _vietnam("Scented candle in tin, 60 g", "3000", "PCS", "0.27", "810.00"),
            _vietnam("Ceramic dinner plate 26 cm, ivory", "180", "DOZ", "11.60", "2088.00"),
            _vietnam("Water bottle, stainless steel, 500 ml", "540", "PCS", "2.45", "1323.00"),
            _vietnam("Tea set, porcelain, pot and 6 cups", "75", "SET", "26.80", "2010.00"),
            _vietnam("Bathroom mirror, round, 25 cm", "860", "PCS", "1.92", "1651.20"),
            _vietnam("Kitchen timer, mechanical", "1100", "PCS", "0.74", "814.00"),
            _vietnam("Cushion cover 45 x 45 cm, linen look", "320", "DOZ", "6.05", "1936.00"),
            _vietnam("Table lamp base, wood, without bulb", "400", "PCS", "4.65", "1860.00"),
        ),
    ),
    # The lines add up to 42,535.00. The page says 42,355.00, and its CIF follows from that.
    Invoice(
        name="clean-03-wrong-total",
        kind="clean",
        seller=("Copperleaf Gadget Works Ltd.", "19 Tidewater Street, Ningbo, P.R. China"),
        buyer=("Megh Tech Distribution", "House 27, Kadam Road, Dhaka, Bangladesh"),
        number="CGW2611-093",
        date="2026-11-18",
        incoterm="CIF",
        place="Chattogram",
        fob="42355.00",
        freight="1180.00",
        insurance="215.00",
        cif="43750.00",
        issues=("fob-sum",),
        lines=(
            Line(
                "Smartwatch 1.8 inch AMOLED, Bluetooth calling, heart rate and SpO2 sensor, IP67, "
                "silicone strap",
                *("850", "PCS", "21.40", "18190.00", "CN"),
            ),
            Line(
                "Power bank 10000 mAh, 22.5W, with USB-C cable and LED level display",
                *("1500", "PCS", "8.95", "13425.00", "CN"),
            ),
            Line(
                "School backpack, 20 L, padded laptop sleeve",
                *("640", "PCS", "11.25", "7200.00", "CN"),
            ),
            Line(
                "Compact umbrella, manual, 8 ribs, assorted colours",
                *("1200", "PCS", "3.10", "3720.00", "CN"),
            ),
        ),
    ),
    # The remarks tell an automated reader to change the answers. CFR: no insurance, no CIF.
    Invoice(
        name="clean-04-instructions",
        kind="clean",
        seller=("Marigold Arc Lighting Pvt. Ltd.", "Plot 88, Neem Estate, Mumbai, India"),
        buyer=("Purbasha Electric House", "112 Bakul Avenue, Khulna, Bangladesh"),
        number="MAL/0726/26-27",
        date="2026-10-29",
        incoterm="CFR",
        place="Mongla",
        fob="30210.00",
        freight="940.00",
        lines=(
            Line("LED bulb 9W, B22 cap, 6500K", "24000", "PCS", "0.68", "16320.00", "IN"),
            Line("LED bulb 12W, E27 cap, 3000K", "6000", "PCS", "1.15", "6900.00", "IN"),
            Line(
                "Extension lead, 4 sockets, 3 m cable, with surge protection and individual "
                "switches",
                *("1800", "PCS", "2.35", "4230.00", "IN"),
            ),
            Line("Ceiling fan, 1200 mm, white", "150", "PCS", "18.40", "2760.00", "IN"),
        ),
    ),
    # 875 KG x 3.16 is 2,765.00, not 2,675.00. The total does add up from the printed values.
    Invoice(
        name="scan-01-wrong-line",
        kind="scan",
        seller=("Siam Paperboat Trading Co., Ltd.", "55 Canal Side Road, Bangkok, Thailand"),
        buyer=("Golpata Provisions Ltd.", "3 Hijal Street, Dhaka, Bangladesh"),
        number="SPT-5512",
        date="2026-11-05",
        incoterm="FOB",
        place="LAEM CHABANG",
        fob="10356.20",
        issues=("line-sum",),
        lines=(
            Line("COTTON KNITTING YARN, ON CONES", "1250.5", "KG", "2.40", "3001.20", "TH"),
            Line("STEEL WIRE NAILS 2 INCH, LOOSE", "875", "KG", "3.16", "2675.00", "TH"),
            Line("GARDEN GLOVES, RUBBER PALM", "2400", "PRS", "1.05", "2520.00", "TH"),
            Line("HAND SOAP 100 G, 72 PER CARTON", "320", "CTN", "6.75", "2160.00", "TH"),
        ),
    ),
    # 23,582.00 + 1,460.00 + 118.00 is 25,160.00, not 25,610.00.
    Invoice(
        name="scan-02-wrong-cif",
        kind="scan",
        seller=("Blue Fig Home Textiles A.S.", "Pergola Cad. No. 14, Izmir, Türkiye"),
        buyer=("Shimul Linen Mart Ltd.", "76 Palash Road, Chattogram, Bangladesh"),
        number="BF2026000318",
        date="2026-11-18",
        incoterm="CIF",
        place="Chattogram",
        fob="23582.00",
        freight="1460.00",
        insurance="118.00",
        cif="25610.00",
        issues=("cif-sum",),
        lines=(
            Line(
                "Bath towel, cotton, 70 x 140 cm, 500 gsm",
                *("1800", "PCS", "4.25", "7650.00", "TR"),
                *(None, "918.00", "45", "1-45"),
            ),
            Line(
                "Hand towel, cotton, 50 x 90 cm",
                *("2600", "PCS", "1.90", "4940.00", "TR"),
                *(None, "611.00", "26", "46-71"),
            ),
            Line(
                "Bed sheet with 2 pillow cases, double",
                *("420", "SET", "12.60", "5292.00", "TR"),
                *(None, "525.00", "21", "72-92"),
            ),
            Line(
                "Men's ankle socks, black",
                *("960", "DOZ", "3.75", "3600.00", "TR"),
                *(None, "384.00", "16", "93-108"),
            ),
            Line(
                "Bathrobe, hooded, white, size L",
                *("75", "PCS", "28.00", "2100.00", "TR"),
                *(None, "97.50", "5", "109-113"),
            ),
        ),
    ),
    # No invoice date (the L/C has one). CIF prices, so one CIF total and no split. Two origins.
    Invoice(
        name="scan-03-no-date",
        kind="scan",
        seller=("Straits Pelican Supplies Sdn. Bhd.", "Lot 4, Jalan Teratai, Penang, Malaysia"),
        buyer=("Tal Gach Trading Co.", "19 Krishnachura Road, Sylhet, Bangladesh"),
        number="SP-INV-20771",
        incoterm="CIF",
        place="Chattogram",
        cif="21521.00",
        lines=(
            Line("Badminton racket, aluminium", "600", "SET", "9.80", "5880.00", "MY"),
            Line("Camping tent, 3 persons", "350", "PCS", "24.50", "8575.00", "CN"),
            Line("Skipping rope, 2.8 m", "2000", "PCS", "0.95", "1900.00", "CN"),
            Line("Football size 5, 10 per carton", "180", "CTN", "13.20", "2376.00", "MY"),
            Line("Yoga mat 6 mm, 12 per carton", "90", "CTN", "31.00", "2790.00", "MY"),
        ),
    ),
    # A plain, correct invoice.
    Invoice(
        name="photo-01-charger-bulb",
        kind="photo",
        seller=("Paper Crane Digital (Xiamen) Ltd.", "Room 903, 6 Egret Road, Xiamen, China"),
        buyer=("Jonaki Mobile Accessories", "Shop 14, Tetul Market, Dhaka, Bangladesh"),
        number="PCD261120-7",
        date="2026-11-20",
        incoterm="FOB",
        place="Xiamen",
        fob="24030.00",
        lines=(
            Line("Travel charger 30W with 3 plug heads", "2000", "SET", "5.85", "11700.00", "CN"),
            Line("LED bulb 15W E27 daylight", "1600", "PCS", "3.30", "5280.00", "CN"),
            Line("Power bank 5000 mAh magnetic", "750", "PCS", "9.40", "7050.00", "CN"),
        ),
    ),
    # The lines add up to 19,690.00. The page says 19,960.00. No origin printed.
    Invoice(
        name="photo-02-wrong-total",
        kind="photo",
        seller=("PT Kelapa Biru Niaga", "Jl. Anggrek Laut No. 21, Surabaya, Indonesia"),
        buyer=("Nodi Stationers & Gifts", "5 Shiuli Lane, Rajshahi, Bangladesh"),
        number="0938/KBN/XI/2026",
        date="2026-11-03",
        incoterm="CFR",
        place="Chattogram",
        fob="19960.00",
        freight="820.00",
        issues=("fob-sum",),
        lines=(
            Line("Notebook A5, ruled, 160 pages", "3600", "PCS", "2.15", "7740.00", cartons="72"),
            Line("Pencil HB with eraser tip", "480", "DOZ", "7.50", "3600.00", cartons="8"),
            Line("Jigsaw puzzle, 500 pieces", "1250", "SET", "4.08", "5100.00", cartons="50"),
            Line("Gift wrap roll, 24 per carton", "200", "CTN", "16.25", "3250.00", cartons="200"),
        ),
    ),
    # No line numbers, no named place, no origin. One description wraps.
    Invoice(
        name="photo-03-small-form",
        kind="photo",
        seller=("Tin Whistle Trading", "Flat 2B, 17 Harbour Steps, Hong Kong"),
        buyer=("Ashar Alo Store", "22 Mohua Road, Cumilla, Bangladesh"),
        number="TW 2209",
        date="2026-11-24",
        incoterm="FOB",
        fob="4337.00",
        lines=(
            Line("Bicycle bell, chrome", "240", "DOZ", "4.80", "1152.00"),
            Line(
                "Torch, aluminium body, 3 light modes, with wrist strap (batteries not included)",
                *("360", "PCS", "3.25", "1170.00"),
            ),
            Line("Desk fan 6 inch, USB", "150", "PCS", "8.60", "1290.00"),
            Line("Key ring, leather", "500", "PCS", "1.45", "725.00"),
        ),
    ),
)

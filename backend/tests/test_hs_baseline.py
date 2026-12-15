import json

from app.hs.keyword import KeywordIndex
from tools.hs_baseline import build_index, predict, read_products

DOCS = [
    ("9403.30.00", "Wooden furniture of a kind used in offices"),
    ("0101.29.00", "Other horses"),
]


def test_read_products_takes_only_id_and_description(tmp_path):
    path = tmp_path / "items.json"
    path.write_text(
        json.dumps(
            [
                {"id": "T001", "desc": "OFFICE DESK WOODEN", "code": "9403.30.00", "sector": "x"},
                {"id": "T002", "desc": "LIVE HORSE", "code": "0101.29.00", "sector": "x"},
            ]
        )
    )
    products = read_products(path)
    assert products == [("T001", "OFFICE DESK WOODEN"), ("T002", "LIVE HORSE")]


def test_predict_maps_each_product_to_a_ranked_list():
    index = KeywordIndex(DOCS)
    products = [("T001", "office wooden desk"), ("T002", "horses")]
    out = predict(index, products, top_n=5)
    assert out["T001"][0] == "9403.30.00"
    assert out["T002"] == ["0101.29.00"]


def test_predict_honours_the_top_n_limit():
    index = KeywordIndex(DOCS)
    out = predict(index, [("T001", "wooden horses furniture")], top_n=1)
    assert len(out["T001"]) == 1


def test_build_index_covers_the_whole_tariff():
    from app.tariff.store import get_tariff

    index = build_index()
    assert len(index) == len(get_tariff())
    assert index.search("live horses")[0].startswith("0101")

import json

from hsmodel.rulings import Ruling, parse_record, read_rulings


def record(product: str, answer: str) -> dict:
    return {
        "messages": [
            {"role": "user", "content": f"What is the HTS US Code for {product}?"},
            {"role": "assistant", "content": f"HTS US Code -> {answer}\nReasoning -> because"},
        ]
    }


def test_reads_the_product_and_its_six_digit_subheading():
    ruling = parse_record(record("Polivac film of PET laminated to polyethylene", "3920.62.0000"))

    assert ruling == Ruling("Polivac film of PET laminated to polyethylene", "3920.62")


def test_keeps_a_ruling_whose_codes_share_one_subheading():
    ruling = parse_record(record("Wireless router", "8517.62.0010; 8517.62.0090"))

    assert ruling == Ruling("Wireless router", "8517.62")


def test_skips_a_ruling_that_splits_across_subheadings():
    assert parse_record(record("Mould and machine", "8477.10.9015; 8480.71.8045")) is None


def test_skips_records_without_a_question_or_an_answer():
    no_answer = record("Thing", "8517.62.0010")
    no_answer["messages"][1]["content"] = "I cannot say."
    no_question = record("Thing", "8517.62.0010")
    no_question["messages"][0]["content"] = "Hello"

    assert parse_record(no_answer) is None
    assert parse_record(no_question) is None
    assert parse_record({"messages": []}) is None


def test_reads_a_file_and_counts_what_it_skipped(tmp_path):
    path = tmp_path / "train.jsonl"
    lines = [
        record("Router", "8517.62.0010"),
        record("Mould and machine", "8477.10.9015; 8480.71.8045"),
        record("LED lamp", "8539.52.0000"),
    ]
    path.write_text("\n".join(json.dumps(line) for line in lines) + "\n\n")

    rulings, skipped = read_rulings(path)

    assert rulings == [Ruling("Router", "8517.62"), Ruling("LED lamp", "8539.52")]
    assert skipped == 1

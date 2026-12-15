from hsmodel.corpus import subheading_texts

WORDING = {
    "8517.62.30": ["Telephone sets", "Other apparatus", "Machines for reception", "Router"],
    "8517.62.40": ["Telephone sets", "Other apparatus", "Machines for reception", "Multiplexer"],
    "8517.62.90": ["Telephone sets", "Other apparatus", "Machines for reception", "Other"],
    "8517.13.00": ["Telephone sets", "Telephone sets for cellular networks", "Smartphones"],
    "6308.00.00": ["Sets of woven fabric and yarn, for retail sale"],
}


def test_a_subheading_reads_as_its_shared_path_then_its_lines():
    texts = subheading_texts(WORDING)

    assert texts["8517.62"] == (
        "Telephone sets > Other apparatus > Machines for reception: Router; Multiplexer; Other"
    )


def test_a_subheading_with_one_line_reads_as_that_line_in_full():
    texts = subheading_texts(WORDING)

    assert texts["8517.13"] == (
        "Telephone sets > Telephone sets for cellular networks > Smartphones"
    )
    assert texts["6308.00"] == "Sets of woven fabric and yarn, for retail sale"


def test_lines_that_repeat_are_listed_once_and_subheadings_are_sorted():
    wording = {
        "8471.49.10": ["Machines", "Systems", "Other"],
        "8471.49.90": ["Machines", "Systems", "Other"],
        "0101.21.00": ["Horses", "Pure-bred"],
    }

    texts = subheading_texts(wording)

    assert texts["8471.49"] == "Machines > Systems > Other"
    assert list(texts) == ["0101.21", "8471.49"]

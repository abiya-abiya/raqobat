from ziyrak.text.alifbo import to_new


def test_to_new_basic():
    assert to_new("Oʻzbekiston shartnoma choʻqqi") == "Özbekiston şartnoma çöqqi"


def test_to_new_leaves_cyrillic_and_keep_words():
    assert to_new("Fair Tech договор shart") == "Fair Tech договор şart"


def test_to_new_tutuq():
    assert to_new("isteʼmolchi ma'lumot") == "isteʼmolçi maʼlumot"


def test_to_new_capitals_and_variants():
    assert to_new("OʻZBEKISTON Shahar gʻalaba bo`ladi oʼrtacha") == "ÖZBEKISTON Şahar ğalaba böladi örtaça"


def test_to_new_keeps_ng_and_punctuation():
    assert to_new("Tong, 'Uzum' (bank).") == "Tong, 'Uzum' (bank)."

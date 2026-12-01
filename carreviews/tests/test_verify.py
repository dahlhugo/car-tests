from carreviews.extract import number_in, quote_found
from carreviews.summarize import check_citations

ARTICLE = """Volvo EX30 – vintertest

Räckvidden blev 312\u00a0km i –8 °C, vilket är ”helt okej” för klassen.
Den   kostar 449 900 kronor.
Laddningen gick
snabbt: 10–80 procent på 28 minuter."""


def test_exact_quote():
    assert quote_found("Räckvidden blev 312 km i –8 °C", ARTICLE)


def test_whitespace_and_line_breaks():
    assert quote_found("Den kostar 449 900 kronor.", ARTICLE)
    assert quote_found("Laddningen gick snabbt: 10-80 procent", ARTICLE)


def test_typographic_quotes_and_dashes():
    assert quote_found('vilket är "helt okej" för klassen', ARTICLE)
    assert quote_found("vintertest", ARTICLE)
    assert quote_found("Volvo EX30 - vintertest", ARTICLE)


def test_case_and_edge_punctuation():
    assert quote_found("“räckvidden blev 312 km”", ARTICLE)


def test_elision_parts_in_order():
    assert quote_found("Räckvidden blev 312 km … för klassen", ARTICLE)
    assert not quote_found("för klassen ... Räckvidden blev", ARTICLE)


def test_invented_or_empty_quote_fails():
    assert not quote_found("Räckvidden blev 350 km", ARTICLE)
    assert not quote_found("The range was 312 km", ARTICLE)
    assert not quote_found("", ARTICLE)
    assert not quote_found(" ... ", ARTICLE)


def test_number_in_quote():
    assert number_in(312, "Räckvidden blev 312\u00a0km")
    assert number_in(5.1, "0–100 km/h på 5,1 sekunder")
    assert number_in(449900, "kostar 449 900 kronor")
    assert number_in(1234, "1.234 km")
    assert number_in(-8, "i –8 °C")
    assert not number_in(350, "Räckvidden blev 312 km")


def test_citations_ok():
    text = "Range is good [r1]. Winter range drops a lot [r1][r2].\nCharging is quick. [r2]"
    assert check_citations(text, {1, 2}) is None


def test_citations_unknown_id():
    assert "unknown review ids [9]" in check_citations("Good car [r9].", {1, 2})


def test_citations_missing():
    error = check_citations("Range is good [r1]. Charging is slow.", {1})
    assert error and "Charging is slow." in error
    assert check_citations("", {1}) == "empty summary"

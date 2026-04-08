from pathlib import Path

import pytest

from backend.app.paper_analysis.models.citation import Citation
from backend.app.paper_analysis.models.latex_object import LatexObject
from backend.app.paper_analysis.parser.citation_parser import CitationParser
from backend.app.paper_analysis.parser.latex_parser import LatexParser

FIXTURES = Path(__file__).parent.parent / "fixtures"


# ------------------------------------------------------------------ helpers

def load(fixture: str) -> list[LatexObject]:
    content = (FIXTURES / fixture / "main.tex").read_text(encoding="utf-8")
    return LatexParser().parse(content)


@pytest.fixture
def parser() -> CitationParser:
    return CitationParser()


# ------------------------------------------------------------------ single citation

def test_single_cite_produces_one_citation(parser):
    citations, issues = parser.parse(load("citation_multi_key"))

    smith = [c for c in citations if c.key == "smith2020"]
    assert len(smith) == 1
    assert issues == []


def test_citation_key_extracted_correctly(parser):
    citations, _ = parser.parse(load("citation_multi_key"))

    assert any(c.key == "smith2020" for c in citations)


def test_citation_location_is_int(parser):
    citations, _ = parser.parse(load("citation_multi_key"))

    for c in citations:
        assert isinstance(c.location, int)
        assert c.location > 0


# ------------------------------------------------------------------ multi-key citations

def test_two_key_cite_produces_two_citations(parser):
    citations, _ = parser.parse(load("citation_multi_key"))

    jones = [c for c in citations if c.key == "jones2019"]
    brown = [c for c in citations if c.key == "brown2021"]
    assert len(jones) == 1
    assert len(brown) == 1


def test_three_key_cite_produces_three_citations(parser):
    citations, _ = parser.parse(load("citation_multi_key"))

    keys = {c.key for c in citations}
    assert {"lee2022", "kim2023", "wang2024"}.issubset(keys)


def test_multi_key_citations_share_same_location(parser):
    citations, _ = parser.parse(load("citation_multi_key"))

    jones = next(c for c in citations if c.key == "jones2019")
    brown = next(c for c in citations if c.key == "brown2021")
    assert jones.location == brown.location


def test_multi_key_citations_share_same_context(parser):
    citations, _ = parser.parse(load("citation_multi_key"))

    jones = next(c for c in citations if c.key == "jones2019")
    brown = next(c for c in citations if c.key == "brown2021")
    assert jones.pre_text == brown.pre_text
    assert jones.post_text == brown.post_text


def test_total_citation_count(parser):
    citations, _ = parser.parse(load("citation_multi_key"))
    # smith(1) + jones+brown(2) + lee+kim+wang(3) = 6
    assert len(citations) == 6


# ------------------------------------------------------------------ citation command variants

def test_all_citation_command_variants_detected(parser):
    citations, _ = parser.parse(load("citation_variants"))

    keys = {c.key for c in citations}
    assert keys == {"a2020", "b2021", "c2022", "d2023", "e2019", "f2018", "g2017"}


def test_citation_variants_each_produce_one_citation(parser):
    citations, _ = parser.parse(load("citation_variants"))
    assert len(citations) == 7


# ------------------------------------------------------------------ pre_text and post_text

def test_pre_text_captured_for_mid_sentence_citation(parser):
    citations, _ = parser.parse(load("citation_context"))

    middle = next(c for c in citations if c.key == "middle2021")
    assert middle.pre_text is not None
    assert "method of" in middle.pre_text


def test_post_text_captured_for_mid_sentence_citation(parser):
    citations, _ = parser.parse(load("citation_context"))

    middle = next(c for c in citations if c.key == "middle2021")
    assert middle.post_text is not None
    assert "closely" in middle.post_text


def test_citation_at_end_of_sentence_has_post_text(parser):
    citations, _ = parser.parse(load("citation_context"))

    end = next(c for c in citations if c.key == "end2019")
    assert end.post_text is not None


def test_citation_at_start_has_no_preceding_text_node(parser):
    citations, _ = parser.parse(load("citation_context"))

    start = next(c for c in citations if c.key == "start2020")
    # No LatexText node before a citation at the start of the document body
    assert start.pre_text is None or start.pre_text == ""


# ------------------------------------------------------------------ raw_text

def test_raw_text_contains_command_name(parser):
    citations, _ = parser.parse(load("citation_multi_key"))

    smith = next(c for c in citations if c.key == "smith2020")
    assert smith.raw_text is not None
    assert "cite" in smith.raw_text.lower()

from __future__ import annotations

import pytest

from backend.app.paper_analysis.recommender.validators import validate_tag_output, validate_type_output


# ---------------------------------------------------------------------------
# validate_tag_output
# ---------------------------------------------------------------------------

def test_tag_valid() -> None:
    slug, reason = validate_tag_output(
        {"tag_slug": "machine-learning", "reason": "The paper presents a novel ML model."},
        valid_slugs=["machine-learning", "nlp", "cv"],
    )
    assert slug == "machine-learning"
    assert "ML" in reason


def test_tag_strips_whitespace() -> None:
    slug, reason = validate_tag_output(
        {"tag_slug": "  nlp  ", "reason": "  Natural language processing paper.  "},
        valid_slugs=["nlp"],
    )
    assert slug == "nlp"
    assert reason == "Natural language processing paper."


def test_tag_missing_slug() -> None:
    with pytest.raises(ValueError, match="tag_slug"):
        validate_tag_output({"reason": "some reason"}, valid_slugs=["nlp"])


def test_tag_empty_slug() -> None:
    with pytest.raises(ValueError, match="tag_slug"):
        validate_tag_output({"tag_slug": "   ", "reason": "some reason"}, valid_slugs=["nlp"])


def test_tag_unknown_slug() -> None:
    with pytest.raises(ValueError, match="Unknown tag slug"):
        validate_tag_output(
            {"tag_slug": "unknown-tag", "reason": "some reason"},
            valid_slugs=["nlp", "cv"],
        )


def test_tag_missing_reason() -> None:
    with pytest.raises(ValueError, match="reason"):
        validate_tag_output({"tag_slug": "nlp"}, valid_slugs=["nlp"])


def test_tag_too_short_reason() -> None:
    with pytest.raises(ValueError, match="reason"):
        validate_tag_output({"tag_slug": "nlp", "reason": "ok"}, valid_slugs=["nlp"])


def test_tag_non_dict_input() -> None:
    with pytest.raises(ValueError, match="JSON object"):
        validate_tag_output(["nlp", "reason"], valid_slugs=["nlp"])  # type: ignore[arg-type]


# ---------------------------------------------------------------------------
# validate_type_output
# ---------------------------------------------------------------------------

def test_type_valid() -> None:
    paper_type, reason = validate_type_output(
        {"paper_type": "ACADEMIC_RESEARCH", "reason": "This is an original research paper."}
    )
    assert paper_type == "ACADEMIC_RESEARCH"


def test_type_case_insensitive() -> None:
    paper_type, _ = validate_type_output(
        {"paper_type": "survey", "reason": "Systematic literature review of the field."}
    )
    assert paper_type == "SURVEY"


def test_type_unknown_value() -> None:
    with pytest.raises(ValueError, match="Unknown paper_type"):
        validate_type_output({"paper_type": "POSTER", "reason": "Poster at a conference."})


def test_type_missing_paper_type() -> None:
    with pytest.raises(ValueError, match="paper_type"):
        validate_type_output({"reason": "some reason"})


def test_type_missing_reason() -> None:
    with pytest.raises(ValueError, match="reason"):
        validate_type_output({"paper_type": "CONFERENCE"})


def test_type_non_dict_input() -> None:
    with pytest.raises(ValueError, match="JSON object"):
        validate_type_output("CONFERENCE")  # type: ignore[arg-type]

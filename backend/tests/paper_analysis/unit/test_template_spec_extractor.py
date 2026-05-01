from __future__ import annotations

from pathlib import Path

import pytest

from backend.app.paper_analysis.parser.template_spec_extractor import (
    SpecDraft,
    TemplateSpecExtractor,
)

FIXTURES = Path(__file__).parent.parent / "fixtures"

ALWAYS_UNRESOLVABLE = {
    "forbidden_class_options",
    "forbidden_packages",
    "max_pages",
    "max_words",
    "required_sections",
    "section_order",
}


def extract_fixture(fixture: str) -> SpecDraft:
    content = (FIXTURES / fixture / "main.tex").read_text(encoding="utf-8")
    return TemplateSpecExtractor().extract(content, style_id=fixture)


# ================================================================== return type

def test_returns_spec_draft() -> None:
    draft = extract_fixture("fp_ieee")
    assert isinstance(draft, SpecDraft)


def test_spec_draft_has_spec_and_unresolvable() -> None:
    draft = extract_fixture("fp_ieee")
    assert hasattr(draft, "spec")
    assert hasattr(draft, "unresolvable")


# ================================================================== style_id passthrough

def test_style_id_is_written_to_spec() -> None:
    draft = extract_fixture("fp_ieee")
    assert draft.spec.style_id == "fp_ieee"


def test_default_style_id_is_extracted() -> None:
    content = (FIXTURES / "fp_acm" / "main.tex").read_text(encoding="utf-8")
    draft = TemplateSpecExtractor().extract(content)
    assert draft.spec.style_id == "extracted"


# ================================================================== document class

@pytest.mark.parametrize(
    ("fixture", "expected_class"),
    [
        ("fp_ieee", "IEEEtran"),
        ("fp_acm", "acmart"),
        ("fp_lncs", "llncs"),
        ("fp_neurips", "article"),
        ("fp_icml", "article"),
        ("fp_aaai", "aaai24"),
        ("fp_acl", "article"),
    ],
)
def test_required_document_class_extracted(fixture: str, expected_class: str) -> None:
    draft = extract_fixture(fixture)
    assert draft.spec.required_document_class == expected_class


# ================================================================== class options

@pytest.mark.parametrize(
    ("fixture", "expected_options"),
    [
        ("fp_ieee", {"conference", "a4paper"}),
        ("fp_acm", {"sigconf", "review"}),
        ("fp_lncs", {"runningheads", "a4paper"}),
        ("fp_aaai", {"letterpaper"}),
        ("fp_acl", {"11pt"}),
    ],
)
def test_required_class_options_contain_expected_subset(
    fixture: str, expected_options: set[str]
) -> None:
    draft = extract_fixture(fixture)
    assert expected_options.issubset(set(draft.spec.required_class_options))


def test_neurips_has_no_class_options() -> None:
    draft = extract_fixture("fp_neurips")
    assert draft.spec.required_class_options == []


# ================================================================== packages

@pytest.mark.parametrize(
    ("fixture", "expected_packages"),
    [
        ("fp_ieee", {"graphicx", "amsmath", "hyperref"}),
        ("fp_acm", {"graphicx", "hyperref", "algorithm"}),
        ("fp_lncs", {"graphicx", "hyperref", "natbib"}),
        ("fp_neurips", {"neurips_2023", "natbib", "algorithmic"}),
        ("fp_icml", {"icml2024", "natbib", "algorithmic"}),
        ("fp_aaai", {"times", "natbib", "graphicx"}),
        ("fp_acl", {"acl", "natbib", "hyperref"}),
    ],
)
def test_required_packages_contain_expected_subset(
    fixture: str, expected_packages: set[str],
) -> None:
    draft = extract_fixture(fixture)
    assert expected_packages.issubset(set(draft.spec.required_packages))


# ================================================================== layout properties

def test_acl_font_size_extracted() -> None:
    # \documentclass[11pt]{article} → required_font_size_pt = 11
    draft = extract_fixture("fp_acl")
    assert draft.spec.required_font_size_pt == 11


def test_ieee_paper_size_extracted() -> None:
    draft = extract_fixture("fp_ieee")
    assert draft.spec.required_paper_size == "a4paper"


def test_aaai_paper_size_extracted() -> None:
    draft = extract_fixture("fp_aaai")
    assert draft.spec.required_paper_size == "letterpaper"


def test_lncs_paper_size_extracted() -> None:
    draft = extract_fixture("fp_lncs")
    assert draft.spec.required_paper_size == "a4paper"


def test_no_explicit_font_size_leaves_field_none() -> None:
    # IEEEtran omits font size in options — extractor does NOT infer the class default
    draft = extract_fixture("fp_ieee")
    assert draft.spec.required_font_size_pt is None


def test_no_explicit_column_count_leaves_field_none() -> None:
    draft = extract_fixture("fp_lncs")
    assert draft.spec.required_column_count is None


# ================================================================== unresolvable fields

def test_unresolvable_contains_all_expected_fields() -> None:
    draft = extract_fixture("fp_ieee")
    assert ALWAYS_UNRESOLVABLE.issubset(set(draft.unresolvable))


@pytest.mark.parametrize("fixture", ["fp_ieee", "fp_acm", "fp_lncs", "fp_aaai", "fp_acl"])
def test_unresolvable_is_same_for_all_fixtures(fixture: str) -> None:
    draft = extract_fixture(fixture)
    assert set(draft.unresolvable) == ALWAYS_UNRESOLVABLE


# ================================================================== empty / no-op template

def test_empty_template_produces_none_class() -> None:
    draft = TemplateSpecExtractor().extract("")
    assert draft.spec.required_document_class is None


def test_empty_template_produces_empty_options_and_packages() -> None:
    draft = TemplateSpecExtractor().extract("")
    assert draft.spec.required_class_options == []
    assert draft.spec.required_packages == []


def test_empty_template_still_lists_unresolvable() -> None:
    draft = TemplateSpecExtractor().extract("")
    assert ALWAYS_UNRESOLVABLE.issubset(set(draft.unresolvable))


# ================================================================== idempotency

def test_extracting_same_template_twice_gives_identical_specs() -> None:
    content = (FIXTURES / "fp_ieee" / "main.tex").read_text(encoding="utf-8")
    extractor = TemplateSpecExtractor()
    draft_a = extractor.extract(content, style_id="ieee")
    draft_b = extractor.extract(content, style_id="ieee")

    assert draft_a.spec.required_document_class == draft_b.spec.required_document_class
    assert draft_a.spec.required_class_options == draft_b.spec.required_class_options
    assert draft_a.spec.required_packages == draft_b.spec.required_packages

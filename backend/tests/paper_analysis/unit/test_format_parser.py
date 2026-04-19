from __future__ import annotations

from pathlib import Path

import pytest

from backend.app.paper_analysis.parser.format_parser import FormatParser
from backend.app.paper_analysis.parser.latex_parser import LatexParser

FIXTURES = Path(__file__).parent.parent / "fixtures"


# ------------------------------------------------------------------ helpers

def parse_fixture(fixture: str) -> FormatParser:
    content = (FIXTURES / fixture / "main.tex").read_text(encoding="utf-8")
    nodes = LatexParser().parse(content)
    fmt, _ = FormatParser().parse(nodes)
    return fmt


# ================================================================== document class extraction

@pytest.mark.parametrize(
    ("fixture", "expected_class", "expected_option_subset"),
    [
        ("fp_ieee", "IEEEtran", {"conference", "a4paper"}),
        ("fp_acm", "acmart", {"sigconf", "review"}),
        ("fp_lncs", "llncs", {"runningheads", "a4paper"}),
        ("fp_neurips", "article", set()),
        ("fp_icml", "article", set()),
        ("fp_aaai", "aaai24", {"letterpaper"}),
        ("fp_acl", "article", {"11pt"}),
    ],
)
def test_example_venue_fixtures_extract_document_class_and_options(
    fixture: str,
    expected_class: str,
    expected_option_subset: set[str],
) -> None:
    fmt = parse_fixture(fixture)

    assert fmt.document_class.value == expected_class
    assert expected_option_subset.issubset(set(fmt.class_options.value))

def test_ieee_document_class() -> None:
    fmt = parse_fixture("fp_ieee")
    assert fmt.document_class.value == "IEEEtran"
    assert fmt.document_class.confidence == 1.0


def test_ieee_class_options() -> None:
    fmt = parse_fixture("fp_ieee")
    assert "conference" in fmt.class_options.value
    assert "a4paper" in fmt.class_options.value


def test_acm_document_class() -> None:
    fmt = parse_fixture("fp_acm")
    assert fmt.document_class.value == "acmart"


def test_acm_class_options() -> None:
    fmt = parse_fixture("fp_acm")
    assert "sigconf" in fmt.class_options.value


def test_lncs_document_class() -> None:
    fmt = parse_fixture("fp_lncs")
    assert fmt.document_class.value == "llncs"


def test_aaai_document_class() -> None:
    fmt = parse_fixture("fp_aaai")
    assert fmt.document_class.value == "aaai24"


# ================================================================== derived layout properties

def test_acl_font_size_derived_from_options() -> None:
    # \documentclass[11pt]{article} → font_size_pt = 11
    fmt = parse_fixture("fp_acl")
    assert fmt.font_size_pt.value == 11
    assert fmt.font_size_pt.confidence == 1.0
    assert fmt.font_size_pt.raw_segment == "11pt"


def test_ieee_paper_size_derived_from_options() -> None:
    # \documentclass[conference,a4paper]{IEEEtran} → paper_size = a4paper
    fmt = parse_fixture("fp_ieee")
    assert fmt.paper_size.value == "a4paper"


def test_lncs_paper_size_derived_from_options() -> None:
    fmt = parse_fixture("fp_lncs")
    assert fmt.paper_size.value == "a4paper"


def test_aaai_paper_size_derived_from_options() -> None:
    fmt = parse_fixture("fp_aaai")
    assert fmt.paper_size.value == "letterpaper"


def test_no_explicit_font_size_returns_none() -> None:
    # IEEEtran doesn't list 10pt in options — parser reports None, checker infers default
    fmt = parse_fixture("fp_ieee")
    assert fmt.font_size_pt.value is None


def test_no_explicit_column_count_returns_none() -> None:
    # None of the fixtures use twocolumn/onecolumn as explicit class options
    fmt = parse_fixture("fp_lncs")
    assert fmt.column_count.value is None


@pytest.mark.parametrize(
    ("fixture", "expected_font_size", "expected_paper_size"),
    [
        ("fp_ieee", None, "a4paper"),
        ("fp_acm", None, None),
        ("fp_lncs", None, "a4paper"),
        ("fp_neurips", None, None),
        ("fp_icml", None, None),
        ("fp_aaai", None, "letterpaper"),
        ("fp_acl", 11, None),
    ],
)
def test_example_venue_fixtures_preserve_only_explicit_layout_options(
    fixture: str,
    expected_font_size: int | None,
    expected_paper_size: str | None,
) -> None:
    fmt = parse_fixture(fixture)

    assert fmt.font_size_pt.value == expected_font_size
    assert fmt.paper_size.value == expected_paper_size


# ================================================================== package extraction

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
def test_example_venue_fixtures_extract_expected_packages(
    fixture: str,
    expected_packages: set[str],
) -> None:
    fmt = parse_fixture(fixture)

    assert expected_packages.issubset(set(fmt.packages.value))

def test_ieee_packages_extracted() -> None:
    fmt = parse_fixture("fp_ieee")
    assert "graphicx" in fmt.packages.value
    assert "amsmath" in fmt.packages.value
    assert "hyperref" in fmt.packages.value


def test_acl_style_package_extracted() -> None:
    # \usepackage[review]{acl} → "acl" in packages
    fmt = parse_fixture("fp_acl")
    assert "acl" in fmt.packages.value


def test_neurips_style_package_extracted() -> None:
    # \usepackage[final]{neurips_2023} → "neurips_2023" in packages
    fmt = parse_fixture("fp_neurips")
    assert "neurips_2023" in fmt.packages.value


def test_icml_style_package_extracted() -> None:
    fmt = parse_fixture("fp_icml")
    assert "icml2024" in fmt.packages.value


def test_no_document_class_returns_none() -> None:
    nodes = LatexParser().parse(r"\begin{document}Hello\end{document}")
    fmt, _ = FormatParser().parse(nodes)
    assert fmt.document_class.value is None
    assert fmt.document_class.confidence == 0.0


def test_no_packages_returns_empty_list() -> None:
    nodes = LatexParser().parse(r"\documentclass{article}" + "\n" + r"\begin{document}Hi\end{document}")
    fmt, _ = FormatParser().parse(nodes)
    assert fmt.packages.value == []


def test_comma_separated_usepackage_list_is_split_into_individual_packages() -> None:
    nodes = LatexParser().parse(
        r"\documentclass{article}" + "\n" + r"\usepackage{amsmath, amssymb, graphicx}"
    )
    fmt, _ = FormatParser().parse(nodes)

    assert fmt.packages.value == ["amsmath", "amssymb", "graphicx"]


# ================================================================== override detection flags

def test_geometry_override_detected() -> None:
    content = r"\documentclass{article}" + "\n" + r"\geometry{margin=1in}" + "\n" + r"\begin{document}Hi\end{document}"
    nodes = LatexParser().parse(content)
    fmt, _ = FormatParser().parse(nodes)
    assert fmt.has_geometry_override.value is True


def test_no_geometry_override_when_absent() -> None:
    fmt = parse_fixture("fp_ieee")
    assert fmt.has_geometry_override.value is False


def test_margin_setlength_detected() -> None:
    content = r"\documentclass{article}" + "\n" + r"\setlength{\textwidth}{14cm}" + "\n" + r"\begin{document}Hi\end{document}"
    nodes = LatexParser().parse(content)
    fmt, _ = FormatParser().parse(nodes)
    assert fmt.has_margin_setlength.value is True


def test_non_margin_setlength_not_flagged() -> None:
    # \setlength{\parindent}{0pt} is not a margin override
    content = r"\documentclass{article}" + "\n" + r"\setlength{\parindent}{0pt}" + "\n" + r"\begin{document}Hi\end{document}"
    nodes = LatexParser().parse(content)
    fmt, _ = FormatParser().parse(nodes)
    assert fmt.has_margin_setlength.value is False


def test_linespread_override_detected() -> None:
    content = r"\documentclass{article}" + "\n" + r"\linespread{1.5}" + "\n" + r"\begin{document}Hi\end{document}"
    nodes = LatexParser().parse(content)
    fmt, _ = FormatParser().parse(nodes)
    assert fmt.has_line_spacing_override.value is True


def test_doublespacing_override_detected() -> None:
    content = r"\documentclass{article}" + "\n" + r"\usepackage{setspace}" + "\n" + r"\begin{document}\doublespacing Hi\end{document}"
    nodes = LatexParser().parse(content)
    fmt, _ = FormatParser().parse(nodes)
    assert fmt.has_line_spacing_override.value is True


def test_negative_vspace_detected() -> None:
    content = r"\documentclass{article}" + "\n" + r"\begin{document}Hi\vspace{-2mm}there\end{document}"
    nodes = LatexParser().parse(content)
    fmt, _ = FormatParser().parse(nodes)
    assert fmt.has_negative_vspace.value is True


def test_positive_vspace_not_flagged() -> None:
    content = r"\documentclass{article}" + "\n" + r"\begin{document}Hi\vspace{10pt}there\end{document}"
    nodes = LatexParser().parse(content)
    fmt, _ = FormatParser().parse(nodes)
    assert fmt.has_negative_vspace.value is False


def test_fontsize_override_detected() -> None:
    content = r"\documentclass{article}" + "\n" + r"\begin{document}\fontsize{12}{14}\selectfont Hi\end{document}"
    nodes = LatexParser().parse(content)
    fmt, _ = FormatParser().parse(nodes)
    assert fmt.has_fontsize_override.value is True


def test_renewcommand_normalsize_override_detected() -> None:
    content = r"\documentclass{article}" + "\n" + r"\renewcommand{\normalsize}{\fontsize{11}{13}\selectfont}" + "\n" + r"\begin{document}Hi\end{document}"
    nodes = LatexParser().parse(content)
    fmt, _ = FormatParser().parse(nodes)
    assert fmt.has_fontsize_override.value is True


def test_no_overrides_in_clean_templates() -> None:
    for fixture in ("fp_ieee", "fp_lncs", "fp_acl", "fp_neurips"):
        fmt = parse_fixture(fixture)
        assert fmt.has_geometry_override.value is False, fixture
        assert fmt.has_margin_setlength.value is False, fixture
        assert fmt.has_line_spacing_override.value is False, fixture
        assert fmt.has_negative_vspace.value is False, fixture
        assert fmt.has_fontsize_override.value is False, fixture

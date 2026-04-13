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


# ================================================================== package extraction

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


# ================================================================== override detection flags

def test_geometry_override_detected() -> None:
    content = r"\documentclass{article}" + "\n" + r"\geometry{margin=1in}" + "\n" + r"\begin{document}Hi\end{document}"
    nodes = LatexParser().parse(content)
    fmt, _ = FormatParser().parse(nodes)
    assert fmt.has_geometry_override is True


def test_no_geometry_override_when_absent() -> None:
    fmt = parse_fixture("fp_ieee")
    assert fmt.has_geometry_override is False


def test_margin_setlength_detected() -> None:
    content = r"\documentclass{article}" + "\n" + r"\setlength{\textwidth}{14cm}" + "\n" + r"\begin{document}Hi\end{document}"
    nodes = LatexParser().parse(content)
    fmt, _ = FormatParser().parse(nodes)
    assert fmt.has_margin_setlength is True


def test_non_margin_setlength_not_flagged() -> None:
    # \setlength{\parindent}{0pt} is not a margin override
    content = r"\documentclass{article}" + "\n" + r"\setlength{\parindent}{0pt}" + "\n" + r"\begin{document}Hi\end{document}"
    nodes = LatexParser().parse(content)
    fmt, _ = FormatParser().parse(nodes)
    assert fmt.has_margin_setlength is False


def test_linespread_override_detected() -> None:
    content = r"\documentclass{article}" + "\n" + r"\linespread{1.5}" + "\n" + r"\begin{document}Hi\end{document}"
    nodes = LatexParser().parse(content)
    fmt, _ = FormatParser().parse(nodes)
    assert fmt.has_line_spacing_override is True


def test_doublespacing_override_detected() -> None:
    content = r"\documentclass{article}" + "\n" + r"\usepackage{setspace}" + "\n" + r"\begin{document}\doublespacing Hi\end{document}"
    nodes = LatexParser().parse(content)
    fmt, _ = FormatParser().parse(nodes)
    assert fmt.has_line_spacing_override is True


def test_negative_vspace_detected() -> None:
    content = r"\documentclass{article}" + "\n" + r"\begin{document}Hi\vspace{-2mm}there\end{document}"
    nodes = LatexParser().parse(content)
    fmt, _ = FormatParser().parse(nodes)
    assert fmt.has_negative_vspace is True


def test_positive_vspace_not_flagged() -> None:
    content = r"\documentclass{article}" + "\n" + r"\begin{document}Hi\vspace{10pt}there\end{document}"
    nodes = LatexParser().parse(content)
    fmt, _ = FormatParser().parse(nodes)
    assert fmt.has_negative_vspace is False


def test_fontsize_override_detected() -> None:
    content = r"\documentclass{article}" + "\n" + r"\begin{document}\fontsize{12}{14}\selectfont Hi\end{document}"
    nodes = LatexParser().parse(content)
    fmt, _ = FormatParser().parse(nodes)
    assert fmt.has_fontsize_override is True


def test_renewcommand_normalsize_override_detected() -> None:
    content = r"\documentclass{article}" + "\n" + r"\renewcommand{\normalsize}{\fontsize{11}{13}\selectfont}" + "\n" + r"\begin{document}Hi\end{document}"
    nodes = LatexParser().parse(content)
    fmt, _ = FormatParser().parse(nodes)
    assert fmt.has_fontsize_override is True


def test_no_overrides_in_clean_templates() -> None:
    for fixture in ("fp_ieee", "fp_lncs", "fp_acl", "fp_neurips"):
        fmt = parse_fixture(fixture)
        assert fmt.has_geometry_override is False, fixture
        assert fmt.has_margin_setlength is False, fixture
        assert fmt.has_line_spacing_override is False, fixture
        assert fmt.has_negative_vspace is False, fixture
        assert fmt.has_fontsize_override is False, fixture

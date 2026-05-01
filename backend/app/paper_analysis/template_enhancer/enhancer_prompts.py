from __future__ import annotations

from .models import SpecDraft


def build_enhancement_prompt(context: str, draft: SpecDraft) -> str:
    """
    Build the LLM prompt for filling in unresolvable FormatSpec fields.

    Parameters
    ----------
    context:
        Concatenated content of the template project's relevant files
        (main.tex, .sty/.cls files capped to STYLE_FILE_CHAR_LIMIT, README.md),
        each separated by a clear file header so the LLM knows which file
        a piece of information came from.
    draft:
        The deterministically produced SpecDraft. Not passed to the LLM —
        used only to document intent. LLM derives all fields independently
        so its answers can be compared against the deterministic extraction.

    Returns a prompt instructing the LLM to return a single JSON object with
    these keys (null for any field it cannot determine with confidence):
      Structural (cross-checked against deterministic extraction):
        - required_document_class  : str | null
        - required_class_options   : list[str] | null
        - required_packages        : list[str] | null
        - required_font_size_pt    : int | null
        - required_column_count    : int | null
        - required_paper_size      : str | null
      Prose-only (primary LLM source):
        - max_pages                : int | null
        - max_words                : int | null
        - required_sections        : list[str] | null
        - section_order            : list[str] | null
        - forbidden_packages       : list[str] | null
        - forbidden_class_options  : list[str] | null
      Evidence:
        - notes                    : list[str]  (file + approximate line citations)
    """
    return f"""\
You are analysing an official LaTeX venue template to extract formatting constraints.
Derive all values independently from the template files below — do not assume anything.

Field definitions:
- required_document_class: the document class name from \\documentclass{{...}}
- required_class_options: list of options from \\documentclass[...] (e.g. ["11pt", "twocolumn"])
- required_packages: list of all package names from \\usepackage{{...}} calls
- required_font_size_pt: body font size in points as an integer (e.g. 10, 11, 12).
  Read from class options if explicit (e.g. "11pt"). If not stated, infer from the
  document class's known default (e.g. IEEEtran defaults to 10pt, article to 10pt).
- required_column_count: 1 for single-column, 2 for two-column. Read from class options
  (e.g. "twocolumn") or known class defaults.
- required_paper_size: paper size string (e.g. "a4paper", "letterpaper"). Read from class
  options or known class defaults.
- max_pages: integer page limit stated anywhere in comments, README, or prose.
  If a range is given (e.g. "8-10 pages"), use the upper bound.
- max_words: integer word limit if stated explicitly. Do NOT infer from page count.
- required_sections: list of section names the venue explicitly mandates (e.g.
  ["Abstract", "Introduction", "References"]). Only include structurally required sections.
- section_order: ordered list of required section names if a specific order is prescribed.
  null if no order is enforced.
- forbidden_packages: list of package names the venue explicitly forbids or warns against.
- forbidden_class_options: list of documentclass options the venue explicitly forbids.
- notes: list of evidence strings, each citing the file name and approximate line where
  you found the information (e.g. "main.tex line 42: page limit stated as 8 pages").
  Include one note per non-null field. Empty list [] if all fields are null.

Return ONLY a valid JSON object with exactly these keys — no prose, no markdown fences:
{{
  "required_document_class": <str or null>,
  "required_class_options": <list[str] or null>,
  "required_packages": <list[str] or null>,
  "required_font_size_pt": <int or null>,
  "required_column_count": <int or null>,
  "required_paper_size": <str or null>,
  "max_pages": <int or null>,
  "max_words": <int or null>,
  "required_sections": <list[str] or null>,
  "section_order": <list[str] or null>,
  "forbidden_packages": <list[str] or null>,
  "forbidden_class_options": <list[str] or null>,
  "notes": <list[str]>
}}

--- TEMPLATE FILES ---
{context}
"""

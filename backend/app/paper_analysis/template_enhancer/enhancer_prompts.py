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
        The deterministically produced SpecDraft. Already-resolved fields are
        passed in so the LLM does not re-derive them; it focuses only on the
        fields listed in draft.unresolvable.

    Returns a prompt instructing the LLM to return a single JSON object with
    these keys (null for any field it cannot determine with confidence):
      - max_pages            : int | null
      - max_words            : int | null
      - required_sections    : list[str] | null
      - section_order        : list[str] | null
      - forbidden_packages   : list[str] | null
      - forbidden_class_options : list[str] | null
      - notes                : list[str]  (evidence citations — file + line)
    """
    raise NotImplementedError

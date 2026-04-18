from __future__ import annotations

from dataclasses import dataclass, field

from ..models.specs import FormatSpec


@dataclass(slots=True)
class SpecDraft:
    """
    A partially or fully populated FormatSpec produced from a venue template.

    spec           — FormatSpec with all fields the system could resolve
    unresolvable   — field names the system could not determine at all;
                     a human reviewer must fill these manually
    llm_inferred   — field names the LLM filled but that need human sign-off
                     before persisting to the DB (LLM may hallucinate or
                     misread ambiguous prose)
    llm_notes      — free-text observations from the LLM pass (e.g. "page limit
                     stated as '8 pages' in prose on line 42 of main.tex") that
                     help a reviewer verify the extracted values
    """

    spec: FormatSpec
    unresolvable: list[str] = field(default_factory=list)
    llm_inferred: list[str] = field(default_factory=list)
    llm_notes: list[str] = field(default_factory=list)

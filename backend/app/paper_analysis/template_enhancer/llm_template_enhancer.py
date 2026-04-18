from __future__ import annotations

from ..llm_client import LLMClient, make_llm_client
from ..models.project import OverleafProject
from ..parser.template_spec_extractor import TemplateSpecExtractor
from .enhancer_prompts import build_enhancement_prompt
from .models import SpecDraft
from .template_loader import TemplateLoader


class LLMTemplateEnhancer:
    """
    Enhances a deterministic SpecDraft with LLM-inferred venue constraints.

    Two entry points:
      enhance_from_url(overleaf_url, style_id)
          Full pipeline — clones the template, runs deterministic extraction,
          then LLM enhancement. Use this when starting from a raw URL.

      enhance(draft, project)
          LLM-only step — use this when the project has already been loaded
          and the deterministic draft already produced.

    Fields filled by the LLM are moved from unresolvable → llm_inferred
    so a human reviewer knows they need sign-off before persisting to the DB.
    Fields the LLM cannot determine with confidence stay in unresolvable.
    """

    def __init__(self, client: LLMClient | None = None) -> None:
        self._client = client or make_llm_client()

    def enhance_from_url(self, overleaf_url: str, style_id: str = "extracted") -> SpecDraft:
        """
        Full pipeline entry point.

        1. TemplateLoader   — clones the Overleaf template project
        2. TemplateSpecExtractor — deterministic extraction (documentclass, packages,
                                   column count, font size, paper size)
        3. enhance()        — LLM fills in the unresolvable fields

        Parameters
        ----------
        overleaf_url:
            Any accepted Overleaf template URL or raw project ID.
        style_id:
            Short identifier written into FormatSpec.style_id.
        """
        raise NotImplementedError

    def enhance(self, draft: SpecDraft, project: OverleafProject) -> SpecDraft:
        """
        LLM enhancement step only.

        Builds the context string from the project files, calls the LLM,
        parses the JSON response, and returns an updated SpecDraft with
        filled fields moved from unresolvable to llm_inferred.

        Parameters
        ----------
        draft:
            Deterministic SpecDraft to enhance.
        project:
            The loaded OverleafProject whose files are used as LLM context.
        """
        raise NotImplementedError

    # ------------------------------------------------------------------
    # Helpers
    # ------------------------------------------------------------------

    def _collect_context(self, project: OverleafProject) -> str:
        """
        Build the LLM context string from the template project files.

        Includes (in order):
          1. main.tex — full content
          2. .sty / .cls files — capped to STYLE_FILE_CHAR_LIMIT each
          3. README.md — full content if present

        Each file is preceded by a header:
          ### FILE: <filename> ###
        so the LLM can cite which file a constraint came from in its notes.
        """
        raise NotImplementedError

    def _call_llm(self, context: str, draft: SpecDraft) -> dict:
        """
        Call the LLM with the enhancement prompt and parse the JSON response.

        Returns the parsed JSON dict. Raises ValueError if the response
        is not valid JSON or is missing required keys.
        """
        raise NotImplementedError

    def _apply_response(self, draft: SpecDraft, response: dict) -> SpecDraft:
        """
        Merge the LLM JSON response into the draft.

        For each non-null field in the response:
          - Write the value into draft.spec
          - Move the field name from draft.unresolvable → draft.llm_inferred

        Appends response["notes"] to draft.llm_notes.
        Fields that are null in the response stay in draft.unresolvable unchanged.
        """
        raise NotImplementedError

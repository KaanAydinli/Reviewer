from __future__ import annotations

import logging

from ..llm_client import LLMClient, make_llm_client
from ..models.project import OverleafProject
from .constants import DESCRIPTION_MAX_ATTEMPTS, DESCRIPTION_MAX_OUTPUT_TOKENS

logger = logging.getLogger(__name__)


class VenueDescriptionGenerator:
    """
    Generates a short human-readable description of a conference/journal venue
    from its LaTeX template files.

    Produces 2–3 sentences covering what the venue is, its formatting style,
    and any notable submission constraints (page limit, column layout, etc.).
    """

    def __init__(self, client: LLMClient | None = None) -> None:
        self._client = client or make_llm_client()

    def generate_from_project(self, project: OverleafProject) -> str:
        context = self._collect_context(project)
        return self.generate(context)

    def generate(self, context: str) -> str:
        """
        Call the LLM with the template file context and return a plain-text
        venue description.  Raises ValueError if all attempts fail.
        """
        prompt = _build_prompt(context)
        max_tokens = min(DESCRIPTION_MAX_OUTPUT_TOKENS, self._client.max_output_tokens)
        last_error: Exception | None = None

        for _ in range(DESCRIPTION_MAX_ATTEMPTS):
            try:
                raw = self._client.complete(prompt, max_tokens=max_tokens)
                if raw and raw.strip():
                    return raw.strip()
                last_error = ValueError("LLM returned empty response")
            except Exception as exc:
                last_error = exc

        raise ValueError(f"VenueDescriptionGenerator failed after {DESCRIPTION_MAX_ATTEMPTS} attempts: {last_error}")

    # ------------------------------------------------------------------

    @staticmethod
    def _collect_context(project: OverleafProject) -> str:
        parts = [f"### FILE: {project.main_tex_file.name} ###\n{project.main_tex_file.content}"]
        for f in project.project_files:
            if f.name.lower() in {"readme.md", "readme"}:
                parts.append(f"### FILE: {f.name} ###\n{f.content}")
        return "\n\n".join(parts)


def _build_prompt(context: str) -> str:
    return f"""\
You are reading the official LaTeX template for an academic conference or journal venue.
Write 2–3 concise sentences that describe this venue for a researcher deciding whether to submit.

Cover: what the venue is (conference / journal / workshop and its field), its formatting style
(document class, column layout, typical page limit if stated), and any notable submission
constraints mentioned in the files.

Write in plain prose — no lists, no headings, no markdown. Do not invent facts not present in
the template.  If the venue name or identity is not clear, describe the template style instead.

--- TEMPLATE FILES ---
{context}
"""

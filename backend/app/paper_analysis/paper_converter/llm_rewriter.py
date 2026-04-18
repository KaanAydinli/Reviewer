from __future__ import annotations

import re

from ..llm_client import LLMClient, make_llm_client
from .constants import (
    CHUNKED_MODE_TOKEN_THRESHOLD,
    MODEL_CONTEXT_WINDOW,
    MODEL_MAX_OUTPUT_TOKENS_EXTENDED,
    OUTPUT_TOKEN_SAFETY_MARGIN,
)
from .models import ConversionAttempt
from .prompts import build_anonymization_prompt, build_chunk_prompt, build_conversion_prompt, build_preamble_prompt


class LLMRewriter:
    """
    Rewrites a LaTeX document from one venue format to another using any
    LLMClient implementation. Model and provider are fully swappable —
    pass a different client to change either without touching this class.

    Two modes depending on document size:
      - Single-pass  : entire combined_tex sent in one prompt (most papers)
      - Chunked      : document split at section boundaries; each section
                       converted separately with a lightweight skeleton of the
                       other sections for context; preamble converted once and
                       prepended (large / book-length documents)

    Mode is selected automatically via _needs_chunking() which uses the
    client's exact token count and max_output_tokens cap.
    The caller (PaperConverter) drives the retry loop — LLMRewriter exposes
    a single rewrite() call that handles one attempt and returns the result.
    """

    def __init__(self, client: LLMClient | None = None) -> None:
        self._client = client or make_llm_client()

    def rewrite(
        self,
        combined_tex: str,
        target_template: str,
        previous_attempts: list[ConversionAttempt],
    ) -> str:
        """
        Performs one rewrite attempt and returns the LLM output as a .tex string.

        combined_tex     — the full source paper with all \\input files inlined
        target_template  — the raw .tex template of the target venue from the DB
        previous_attempts — all prior attempts (output + tectonic error) so the
                            LLM sees what it already tried and why it failed

        Automatically selects single-pass or chunked mode based on exact token
        count of combined_tex via _needs_chunking().
        """
        if self._needs_chunking(combined_tex):
            return self._chunked_pass(combined_tex, target_template, previous_attempts)
        return self._single_pass(combined_tex, target_template, previous_attempts)

    def anonymize(
        self,
        combined_tex: str,
        previous_attempts: list[ConversionAttempt],
    ) -> str:
        """
        Performs one anonymization attempt and returns the LLM output as a .tex string.

        Always runs single-pass — anonymization only touches pre-section author
        blocks, so chunked mode is not needed regardless of document size.
        """
        prompt = build_anonymization_prompt(combined_tex, previous_attempts)
        return self._call_llm(prompt, expected_output_tex=combined_tex)

    # ------------------------------------------------------------------
    # Mode selection
    # ------------------------------------------------------------------

    def _count_tokens(self, prompt: str) -> int:
        """
        Returns the exact token count of prompt using the Anthropic SDK's
        client.messages.count_tokens() endpoint.
        Called before every LLM request so we know the real prompt size.
        """
        return self._client.count_tokens(prompt)

    def _compute_max_output_tokens(
        self,
        prompt_tokens: int,
        expected_output_tokens: int,
    ) -> int:
        """
        Computes the max_tokens value to pass to the API for this specific call.

        Logic:
          available = MODEL_CONTEXT_WINDOW - prompt_tokens - OUTPUT_TOKEN_SAFETY_MARGIN
          capped     = min(expected_output_tokens + OUTPUT_TOKEN_SAFETY_MARGIN,
                          MODEL_MAX_OUTPUT_TOKENS_EXTENDED)
          return     min(available, capped)

        Raises ValueError if prompt_tokens alone exceeds the context window.
        """
        if prompt_tokens >= MODEL_CONTEXT_WINDOW:
            raise ValueError(
                f"Prompt is {prompt_tokens} tokens, which exceeds the context window "
                f"of {MODEL_CONTEXT_WINDOW}. Use chunked mode or reduce the document."
            )
        available = MODEL_CONTEXT_WINDOW - prompt_tokens - OUTPUT_TOKEN_SAFETY_MARGIN
        capped = min(
            expected_output_tokens + OUTPUT_TOKEN_SAFETY_MARGIN,
            MODEL_MAX_OUTPUT_TOKENS_EXTENDED,
        )
        return min(available, capped)

    def _needs_chunking(self, combined_tex: str) -> bool:
        """
        Returns True if the expected output token count (approximated as the
        token count of combined_tex itself, since rewrite output ≈ input size)
        exceeds CHUNKED_MODE_TOKEN_THRESHOLD.

        Uses _count_tokens on combined_tex directly — no need to build the
        full prompt here, we only care about the output side of the budget.
        """
        return self._count_tokens(combined_tex) > CHUNKED_MODE_TOKEN_THRESHOLD

    # ------------------------------------------------------------------
    # Single-pass mode
    # ------------------------------------------------------------------

    def _single_pass(
        self,
        combined_tex: str,
        target_template: str,
        previous_attempts: list[ConversionAttempt],
    ) -> str:
        """
        Builds a single prompt containing the full combined_tex and calls the LLM.
        Returns the raw LLM response text (the converted .tex).
        """
        prompt = build_conversion_prompt(combined_tex, target_template, previous_attempts)
        return self._call_llm(prompt, expected_output_tex=combined_tex)

    # ------------------------------------------------------------------
    # Chunked mode
    # ------------------------------------------------------------------

    def _chunked_pass(
        self,
        combined_tex: str,
        target_template: str,
        previous_attempts: list[ConversionAttempt],
    ) -> str:
        """
        Splits combined_tex into sections, converts each section individually
        with a lightweight skeleton of the other sections for context, then
        reassembles the full document.

        Preamble is converted separately as the first step.
        Returns the reassembled converted .tex string.
        """
        preamble = self._extract_preamble(combined_tex)
        sections = self._split_into_sections(combined_tex)

        converted_preamble = self._call_llm(
            build_preamble_prompt(preamble, target_template),
            expected_output_tex=preamble,
        )

        converted_sections: list[str] = []
        for i, (title, body) in enumerate(sections):
            other_sections = sections[:i] + sections[i + 1:]
            skeleton = self._build_skeleton(other_sections)
            prompt = build_chunk_prompt(
                title, body, skeleton, target_template, previous_attempts
            )
            converted_sections.append(self._call_llm(prompt, expected_output_tex=body))

        body_content = "\n\n".join(converted_sections)
        return (
            f"{converted_preamble}\n\n"
            f"\\begin{{document}}\n{body_content}\n\\end{{document}}"
        )

    def _build_skeleton(self, sections: list[tuple[str, str]]) -> str:
        """
        Produces a lightweight document skeleton from a list of (title, body) pairs.
        Each entry contains the section title and its first sentence only.
        Used as context when converting individual chunks.
        """
        lines: list[str] = []
        for title, body in sections:
            first_sentence = re.split(r"(?<=[.!?])\s", body.strip(), maxsplit=1)[0]
            lines.append(f"\\section{{{title}}}\n{first_sentence} ...")
        return "\n\n".join(lines)

    def _split_into_sections(self, tex: str) -> list[tuple[str, str]]:
        """
        Splits the body of tex (inside \\begin{document}) at \\section boundaries.
        Returns a list of (title, body) tuples in document order.
        Preamble is excluded — it is handled separately.
        """
        begin = tex.find(r"\begin{document}")
        end = tex.find(r"\end{document}")
        body = tex[begin + len(r"\begin{document}"):end] if begin != -1 else tex

        pattern = re.compile(r"\\section\*?\{([^}]+)\}")
        matches = list(pattern.finditer(body))
        if not matches:
            return [("", body.strip())]

        sections: list[tuple[str, str]] = []
        for i, match in enumerate(matches):
            title = match.group(1)
            content_start = match.end()
            content_end = matches[i + 1].start() if i + 1 < len(matches) else len(body)
            sections.append((title, body[content_start:content_end].strip()))
        return sections

    def _extract_preamble(self, tex: str) -> str:
        """Returns everything before \\begin{document}, or empty string."""
        idx = tex.find(r"\begin{document}")
        return tex[:idx].strip() if idx != -1 else ""

    # ------------------------------------------------------------------
    # LLM call
    # ------------------------------------------------------------------

    def _call_llm(self, prompt: str, expected_output_tex: str) -> str:
        """
        Calls the LLM and returns the extracted .tex from inside the ```latex fence.

        Steps:
          1. Count exact prompt tokens via _count_tokens(prompt)
          2. Count expected output tokens via _count_tokens(expected_output_tex)
          3. Compute max_tokens via _compute_max_output_tokens(...)
          4. Call the LLM with the computed max_tokens
          5. Extract content between ```latex and ``` fences
          6. Raise RuntimeError if the response is empty or fence is missing

        expected_output_tex is the original combined_tex (or the current chunk
        for chunked mode) — used to size the output budget since rewrite output
        ≈ input size.
        """
        prompt_tokens = self._count_tokens(prompt)
        output_tokens = self._count_tokens(expected_output_tex)
        max_tokens = self._compute_max_output_tokens(prompt_tokens, output_tokens)

        raw = self._client.complete(prompt, max_tokens=max_tokens)

        if not raw:
            raise RuntimeError("LLM returned an empty response.")

        match = re.search(r"```latex\s*(.*?)\s*```", raw, re.DOTALL)
        if not match:
            raise RuntimeError(
                "LLM response did not contain a ```latex ... ``` fence.\n"
                f"Raw response:\n{raw[:500]}"
            )

        extracted = match.group(1).strip()
        if not extracted:
            raise RuntimeError("LLM returned an empty latex fence.")

        return extracted

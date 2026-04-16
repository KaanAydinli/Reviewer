from __future__ import annotations

from ..llm_client import LLMClient, make_llm_client
from ..models.profiles import VenueProfile
from .constants import (
    CHUNKED_MODE_TOKEN_THRESHOLD,
    MODEL_CONTEXT_WINDOW,
    MODEL_MAX_OUTPUT_TOKENS,
    MODEL_MAX_OUTPUT_TOKENS_EXTENDED,
    OUTPUT_TOKEN_SAFETY_MARGIN,
    MAX_RETRIES,
)
from .models import ConversionAttempt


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
        source_venue: VenueProfile,
        target_venue: VenueProfile,
        previous_attempts: list[ConversionAttempt],
    ) -> str:
        """
        Performs one rewrite attempt and returns the LLM output as a .tex string.

        previous_attempts contains all prior attempts (output + error) so the
        LLM can see what it already tried and why it failed.

        Automatically selects single-pass or chunked mode based on exact token
        count of combined_tex via _needs_chunking().
        """
        ...

    # ------------------------------------------------------------------
    # Mode selection
    # ------------------------------------------------------------------

    def _count_tokens(self, prompt: str) -> int:
        """
        Returns the exact token count of prompt using the Anthropic SDK's
        client.messages.count_tokens() endpoint.
        Called before every LLM request so we know the real prompt size.
        """
        ...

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
        ...

    def _needs_chunking(self, combined_tex: str) -> bool:
        """
        Returns True if the expected output token count (approximated as the
        token count of combined_tex itself, since rewrite output ≈ input size)
        exceeds CHUNKED_MODE_TOKEN_THRESHOLD.

        Uses _count_tokens on combined_tex directly — no need to build the
        full prompt here, we only care about the output side of the budget.
        """
        ...

    # ------------------------------------------------------------------
    # Single-pass mode
    # ------------------------------------------------------------------

    def _single_pass(
        self,
        combined_tex: str,
        source_venue: VenueProfile,
        target_venue: VenueProfile,
        previous_attempts: list[ConversionAttempt],
    ) -> str:
        """
        Builds a single prompt containing the full combined_tex and calls the LLM.
        Returns the raw LLM response text (the converted .tex).
        """
        ...

    def _build_prompt(
        self,
        combined_tex: str,
        source_venue: VenueProfile,
        target_venue: VenueProfile,
        previous_attempts: list[ConversionAttempt],
    ) -> str:
        """
        Builds the full conversion prompt for single-pass mode.

        Includes:
          - System instruction: role, output format, what NOT to change (content)
          - Source venue spec (documentclass, packages, required sections)
          - Target venue spec (same fields)
          - The full combined_tex
          - Previous attempts section (empty on first try): each attempt's output
            and the tectonic error it produced, so the LLM learns from failures
        """
        ...

    # ------------------------------------------------------------------
    # Chunked mode
    # ------------------------------------------------------------------

    def _chunked_pass(
        self,
        combined_tex: str,
        source_venue: VenueProfile,
        target_venue: VenueProfile,
        previous_attempts: list[ConversionAttempt],
    ) -> str:
        """
        Splits combined_tex into sections, converts each section individually
        with a lightweight skeleton of the other sections for context, then
        reassembles the full document.

        Preamble is converted separately as the first step.
        Returns the reassembled converted .tex string.
        """
        ...

    def _build_chunk_prompt(
        self,
        current_section_title: str,
        current_section_body: str,
        skeleton: str,
        source_venue: VenueProfile,
        target_venue: VenueProfile,
        previous_attempts: list[ConversionAttempt],
    ) -> str:
        """
        Builds the conversion prompt for a single section chunk.

        skeleton contains the titles and first sentences of all other sections
        so the LLM understands document context without receiving their full content.
        """
        ...

    def _build_skeleton(self, sections: list[tuple[str, str]]) -> str:
        """
        Produces a lightweight document skeleton from a list of (title, body) pairs.
        Each entry contains the section title and its first sentence only.
        Used as context when converting individual chunks.
        """
        ...

    def _split_into_sections(self, tex: str) -> list[tuple[str, str]]:
        """
        Splits the body of tex (inside \\begin{document}) at \\section boundaries.
        Returns a list of (title, body) tuples in document order.
        Preamble is excluded — it is handled separately.
        """
        ...

    def _extract_preamble(self, tex: str) -> str:
        """Returns everything before \\begin{document}, or empty string."""
        ...

    def _build_preamble_prompt(
        self,
        preamble: str,
        source_venue: VenueProfile,
        target_venue: VenueProfile,
    ) -> str:
        """
        Builds a focused prompt to convert only the preamble (documentclass,
        packages, options) from source to target venue. Used in chunked mode.
        """
        ...

    # ------------------------------------------------------------------
    # LLM call
    # ------------------------------------------------------------------

    def _call_llm(self, prompt: str, expected_output_tex: str) -> str:
        """
        Sends prompt to Claude Sonnet 4.6 via the Anthropic API and returns
        the raw response text.

        Steps:
          1. Count exact prompt tokens via _count_tokens(prompt)
          2. Count expected output tokens via _count_tokens(expected_output_tex)
          3. Compute max_tokens via _compute_max_output_tokens(...)
          4. Call the API with the computed max_tokens
          5. Raise RuntimeError if the API call fails or response is empty

        expected_output_tex is the original combined_tex (or the current chunk
        for chunked mode) — used to size the output budget since rewrite output
        ≈ input size.
        """
        ...

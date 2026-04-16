from __future__ import annotations

from dataclasses import dataclass, field


@dataclass(slots=True)
class ConversionAttempt:
    """
    Records the output and error from a single LLM rewrite attempt.
    Accumulated across retries so the LLM sees full history on each retry.
    """

    attempt_number: int
    output_tex: str
    error: str = ""


@dataclass(slots=True)
class ConversionResult:
    """
    Final output of PaperConverter.convert().

    converted_tex    — clean .tex, no review markers, ready to compile
    review_tex       — same content with two annotation layers:
                         1. % CHANGED comments on preamble (documentclass, packages)
                         2. \\replaced{}{} word-level diff markers on changed body content
    similarity_score — document-level word-overlap ratio (0.0–1.0): how much of the
                       original prose content was preserved across the full document
    success          — False if tectonic never compiled after all retry attempts
    attempts         — number of LLM calls made
    errors           — tectonic / compilation errors from each failed attempt
    """

    converted_tex: str
    review_tex: str
    similarity_score: float
    success: bool
    attempts: int
    errors: list[str] = field(default_factory=list)

    @staticmethod
    def failed(errors: list[str], attempts: int) -> ConversionResult:
        """Convenience constructor for a fully failed conversion."""
        return ConversionResult(
            converted_tex="",
            review_tex="",
            similarity_score=0.0,
            success=False,
            attempts=attempts,
            errors=errors,
        )

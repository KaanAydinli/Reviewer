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
    Final output of PaperConverter.convert() / PaperConverter.anonymize().

    review_tex       — single output file: the converted/anonymized .tex with
                       comment-based annotation layers showing what changed:
                         1. % CHANGED comments on preamble (documentclass, packages)
                         2. % CHANGED / % WAS: blocks on changed body paragraphs
                       Annotations are pure LaTeX comments — the file compiles as-is.
    similarity_score — document-level word-overlap ratio (0.0–1.0): how much of the
                       original prose content was preserved across the full document
    success          — False if checks never passed after all retry attempts
    attempts         — number of LLM calls made
    errors           — error strings from each failed attempt
    warnings         — non-fatal issues for the final successful output
    """

    review_tex: str
    similarity_score: float
    success: bool
    attempts: int
    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    last_attempt_tex: str = ""

    @staticmethod
    def failed(errors: list[str], attempts: int, last_attempt_tex: str = "") -> ConversionResult:
        """Convenience constructor for a fully failed conversion."""
        return ConversionResult(
            review_tex="",
            similarity_score=0.0,
            success=False,
            attempts=attempts,
            errors=errors,
            warnings=[],
            last_attempt_tex=last_attempt_tex,
        )

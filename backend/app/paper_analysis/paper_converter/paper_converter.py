from __future__ import annotations

from ..models.issues import ParseResult
from ..models.profiles import VenueProfile
from ..parser.latex_compiler import LatexCompiler
from ..parser.project_loader import OverleafProjectLoader
from .constants import MAX_RETRIES, SIMILARITY_THRESHOLD
from .llm_rewriter import LLMRewriter
from .models import ConversionAttempt, ConversionResult
from .review_annotator import ReviewAnnotator
from .similarity_checker import SimilarityChecker


class PaperConverter:
    """
    Orchestrates the full conversion pipeline:

      1. LLMRewriter   — rewrites combined_tex to match the target venue
      2. tectonic      — compiles the output; on failure, retries via LLMRewriter
                         (up to MAX_RETRIES attempts, each retry includes full
                          history of prior attempts + errors)
      3. SimilarityChecker — compares original vs converted text content
                              per section; flags sections below threshold
      4. ReviewAnnotator   — produces review_tex with % CHANGED preamble
                              comments and \\replaced{}{} section markers
      5. Returns ConversionResult with both converted_tex and review_tex

    Usage:
        result = PaperConverter().convert(parse_result, source_venue, target_venue)
    """

    def convert(
        self,
        parse_result: ParseResult,
        source_venue: VenueProfile,
        target_venue: VenueProfile,
        max_retries: int = MAX_RETRIES,
        similarity_threshold: float = SIMILARITY_THRESHOLD,
    ) -> ConversionResult:
        """
        Entry point. Runs the full pipeline and returns a ConversionResult.

        Returns ConversionResult.failed(...) if tectonic never succeeds after
        all retry attempts.
        """
        ...

    # ------------------------------------------------------------------
    # Compilation
    # ------------------------------------------------------------------

    def _compile(self, tex: str) -> tuple[bool, str]:
        """
        Writes tex to a temporary directory and compiles it with tectonic
        via LatexCompiler.

        Returns (success, error_message).
        success=True means tectonic exited cleanly.
        error_message is empty on success, populated on failure.
        """
        ...

    # ------------------------------------------------------------------
    # Helpers
    # ------------------------------------------------------------------

    def _make_temp_project(self, tex: str):
        """
        Wraps a raw .tex string into a minimal OverleafProject so it can be
        passed to LatexCompiler, which expects a project rather than a raw string.
        """
        ...

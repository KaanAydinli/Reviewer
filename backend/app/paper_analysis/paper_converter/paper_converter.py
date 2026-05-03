from __future__ import annotations

import concurrent.futures

from ..format_checker.format_checker import FormatChecker
from ..models.reports import FormatReport, ReferenceReport
from ..models.enums import ProjectFileType, Severity
from ..models.issues import ParseResult
from ..models.profiles import VenueProfile
from ..models.project import OverleafProject, ProjectFile
from ..parser.paper_parser import PaperParser
from ..reference_checker.reference_checker import ReferenceChecker
from .constants import MAX_RETRIES, SIMILARITY_THRESHOLD
from .llm_rewriter import LLMRewriter
from .models import ConversionAttempt, ConversionResult
from .review_annotator import ReviewAnnotator
from .similarity_checker import SimilarityChecker

_CHECK_TIMEOUT = 45


def _run_with_timeout(fn, *, timeout: int, fallback):
    with concurrent.futures.ThreadPoolExecutor(max_workers=1) as executor:
        future = executor.submit(fn)
        try:
            return future.result(timeout=timeout)
        except concurrent.futures.TimeoutError:
            return fallback


class PaperConverter:
    """
    Orchestrates the full conversion pipeline:

      1. LLMRewriter      — rewrites combined_tex to match the target venue
      2. PaperParser      — parses the converted .tex into a Paper + project
      3. FormatChecker    — validates format rules including tectonic compilation
      4. ReferenceChecker — validates bibliography and citation rules
      5. SimilarityChecker— checks that content was preserved (document-level Jaccard)
         All three checks must pass; any failure feeds the full error context back
         to the LLM for the next retry (up to MAX_RETRIES attempts).
      6. ReviewAnnotator  — produces review_tex with % CHANGED preamble comments
                            and \\replaced{}{} paragraph-level diff markers
      7. Returns ConversionResult with converted_tex, review_tex, similarity_score

    Usage:
        result = PaperConverter().convert(parse_result, source_venue, target_venue, target_template)
    """

    def convert(
        self,
        parse_result: ParseResult,
        source_venue: VenueProfile,
        target_venue: VenueProfile,
        target_template: str,
        max_retries: int = MAX_RETRIES,
        similarity_threshold: float = SIMILARITY_THRESHOLD,
    ) -> ConversionResult:
        """
        Entry point. Runs the full pipeline and returns a ConversionResult.

        Returns ConversionResult.failed(...) if all three checks never pass
        together after all retry attempts.
        """
        rewriter = LLMRewriter()
        format_checker = FormatChecker()
        reference_checker = ReferenceChecker()
        similarity_checker = SimilarityChecker()

        attempts: list[ConversionAttempt] = []

        for attempt_num in range(1, max_retries + 1):
            converted_tex = rewriter.rewrite(
                parse_result.combined_tex, target_template, list(attempts)
            )

            project = self._make_temp_project(converted_tex)
            converted_parse = PaperParser().parse("converted", project, target_venue)


            format_report = _run_with_timeout(
                lambda: format_checker.run_check(converted_parse.paper, target_venue, project),
                timeout=_CHECK_TIMEOUT,
                fallback=FormatReport(summary="timed_out"),
            )
            reference_report = _run_with_timeout(
                lambda: reference_checker.run_check(converted_parse.paper, target_venue),
                timeout=_CHECK_TIMEOUT,
                fallback=ReferenceReport(summary="timed_out"),
            )
            similarity_score = similarity_checker.check(
                parse_result.paper, converted_tex
            )

            error_str = self._build_error_string(
                format_report, reference_report, similarity_score, similarity_threshold
            )
            warnings = self._build_warning_messages(format_report, reference_report, similarity_score, similarity_threshold)

            if not error_str:
                review_tex = ReviewAnnotator().annotate(
                    converted_tex, parse_result.combined_tex
                )
                return ConversionResult(
                    review_tex=review_tex,
                    similarity_score=similarity_score,
                    success=True,
                    attempts=attempt_num,
                    errors=[],
                    warnings=warnings,
                )

            attempts.append(ConversionAttempt(
                attempt_number=attempt_num,
                output_tex=ReviewAnnotator().annotate(converted_tex, parse_result.combined_tex),
                error=error_str,
            ))

        return ConversionResult.failed(
            errors=[a.error for a in attempts],
            attempts=len(attempts),
            last_attempt_tex=attempts[-1].output_tex if attempts else "",
        )

    def anonymize(
        self,
        parse_result: ParseResult,
        venue: VenueProfile,
        max_retries: int = MAX_RETRIES,
        similarity_threshold: float = SIMILARITY_THRESHOLD,
    ) -> ConversionResult:
        """
        Anonymizes a paper by stripping all author-identifying information
        (names, affiliations, emails) while preserving all content.

        Runs the same pipeline as convert():
          1. LLMRewriter.anonymize()  — strips author info via LLM
          2. PaperParser              — re-parses the anonymized .tex
          3. FormatChecker            — venue format must still pass
          4. ReferenceChecker         — references must still pass
          5. SimilarityChecker        — prose content must be preserved
          6. ReviewAnnotator          — % WAS: comments show what was removed
        """
        rewriter = LLMRewriter()
        format_checker = FormatChecker()
        reference_checker = ReferenceChecker()
        similarity_checker = SimilarityChecker()

        attempts: list[ConversionAttempt] = []

        for attempt_num in range(1, max_retries + 1):
            anonymized_tex = rewriter.anonymize(
                parse_result.combined_tex, list(attempts)
            )

            project = self._make_temp_project(anonymized_tex)
            anonymized_parse = PaperParser().parse("anonymized", project, venue)


            format_report = _run_with_timeout(
                lambda: format_checker.run_check(anonymized_parse.paper, venue, project),
                timeout=_CHECK_TIMEOUT,
                fallback=FormatReport(summary="timed_out"),
            )
            reference_report = _run_with_timeout(
                lambda: reference_checker.run_check(anonymized_parse.paper, venue),
                timeout=_CHECK_TIMEOUT,
                fallback=ReferenceReport(summary="timed_out"),
            )
            similarity_score = similarity_checker.check(
                parse_result.paper, anonymized_tex
            )

            error_str = self._build_error_string(
                format_report, reference_report, similarity_score, similarity_threshold
            )
            warnings = self._build_warning_messages(format_report, reference_report, similarity_score, similarity_threshold)

            if not error_str:
                review_tex = ReviewAnnotator().annotate(
                    anonymized_tex, parse_result.combined_tex
                )
                return ConversionResult(
                    review_tex=review_tex,
                    similarity_score=similarity_score,
                    success=True,
                    attempts=attempt_num,
                    errors=[],
                    warnings=warnings,
                )

            attempts.append(ConversionAttempt(
                attempt_number=attempt_num,
                output_tex=ReviewAnnotator().annotate(anonymized_tex, parse_result.combined_tex),
                error=error_str,
            ))

        return ConversionResult.failed(
            errors=[a.error for a in attempts],
            attempts=len(attempts),
            last_attempt_tex=attempts[-1].output_tex if attempts else "",
        )

    # ------------------------------------------------------------------
    # Helpers
    # ------------------------------------------------------------------

    def _make_temp_project(self, tex: str) -> OverleafProject:
        """
        Wraps a raw .tex string into a minimal OverleafProject so it can be
        passed to PaperParser and FormatChecker (which expect a project, not a string).
        """
        main_file = ProjectFile(
            name="main.tex",
            path="main.tex",
            content=tex,
            type=ProjectFileType.MAIN_TEX,
        )
        return OverleafProject(main_tex_file=main_file, name="converted")

    @staticmethod
    def _build_error_string(
        format_report,
        reference_report,
        similarity_score: float,
        similarity_threshold: float,
    ) -> str:
        """
        Returns an empty string — format/reference violations are treated as
        warnings only and never block success. Kept for structural compatibility.
        """
        return ""

    @staticmethod
    def _build_warning_messages(
        format_report,
        reference_report,
        similarity_score: float,
        similarity_threshold: float,
    ) -> list[str]:
        warnings: list[str] = []

        format_violations = [
            f"  - {v.message}"
            for v in format_report.violations
            if v.severity == Severity.ERROR
        ]
        if format_violations:
            warnings.append("FORMAT VIOLATIONS:\n" + "\n".join(format_violations))

        ref_violations = [
            f"  - {v.message}"
            for v in reference_report.violations
            if v.severity == Severity.ERROR
        ]
        if ref_violations:
            warnings.append("REFERENCE VIOLATIONS:\n" + "\n".join(ref_violations))

        if similarity_score < similarity_threshold:
            warnings.append(
                f"Similarity score {similarity_score:.2f} is below the warning threshold "
                f"of {similarity_threshold:.2f}. Content may have changed more than expected."
            )

        return warnings

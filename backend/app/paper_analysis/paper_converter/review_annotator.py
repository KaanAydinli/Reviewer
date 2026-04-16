from __future__ import annotations

from .models import SectionSimilarity


class ReviewAnnotator:
    """
    Produces the review_tex file from a clean converted_tex by injecting
    two layers of annotations:

    Layer 1 — Structural changes (preamble only, always added):
        % CHANGED: \\documentclass[sigconf]{acmart}  →  \\documentclass[conference]{IEEEtran}
        % CHANGED: removed \\usepackage{acmart}
        % CHANGED: added \\usepackage{cite}

    Layer 2 — Content changes (body sections, only when below similarity threshold):
        \\usepackage[draft]{changes}  injected into preamble
        % REVIEW [similarity: 0.71] — below threshold, verify content
        \\replaced{new text}{original text}

    The user can switch \\usepackage[draft]{changes} → [final] to hide all
    content markers and produce a clean PDF instantly.
    """

    def annotate(
        self,
        converted_tex: str,
        original_tex: str,
        section_similarities: list[SectionSimilarity],
    ) -> str:
        """
        Entry point. Produces the fully annotated review_tex string.

        Steps:
          1. Diff preambles → build % CHANGED comment lines
          2. Inject % CHANGED comments above each changed preamble line
          3. Inject \\usepackage[draft]{changes} into the converted preamble
          4. Walk body sections — annotate those below threshold with
             % REVIEW comment + \\replaced{converted}{original} wrapper
        """
        ...

    # ------------------------------------------------------------------
    # Preamble annotation (Layer 1)
    # ------------------------------------------------------------------

    def _diff_preamble(
        self,
        original_tex: str,
        converted_tex: str,
    ) -> list[str]:
        """
        Extracts the preamble (everything before \\begin{document}) from both
        files and computes a line-level diff.

        Returns a list of human-readable change strings, e.g.:
          "\\documentclass[sigconf]{acmart}  →  \\documentclass[conference]{IEEEtran}"
          "removed \\usepackage{acmart}"
          "added \\usepackage{cite}"
        """
        ...

    def _inject_preamble_comments(
        self,
        converted_tex: str,
        changes: list[str],
    ) -> str:
        """
        Inserts a % CHANGED: <change> comment immediately above the affected
        line in the converted preamble. If the affected line cannot be located,
        appends the comment block at the top of the preamble instead.
        """
        ...

    def _inject_changes_package(self, tex: str) -> str:
        """
        Inserts \\usepackage[draft]{changes} into the preamble of tex,
        immediately before \\begin{document}. If the changes package is
        already present, leaves it untouched.
        """
        ...

    # ------------------------------------------------------------------
    # Section annotation (Layer 2)
    # ------------------------------------------------------------------

    def _annotate_sections(
        self,
        converted_tex: str,
        original_tex: str,
        section_similarities: list[SectionSimilarity],
    ) -> str:
        """
        For each section in section_similarities:
          - Always prepends:  % REVIEW [similarity: X.XX] — <status message>
          - If below threshold: wraps the section body with \\replaced{converted}{original}

        Sections at or above the threshold get the comment only (no \\replaced wrapper).
        """
        ...

    def _wrap_with_replaced(
        self,
        converted_body: str,
        original_body: str,
    ) -> str:
        """
        Wraps converted_body and original_body in a \\replaced{}{} command.
        Handles multi-paragraph bodies by using a group wrapper so the
        changes package renders the full block as one replacement unit.
        """
        ...

    # ------------------------------------------------------------------
    # Helpers
    # ------------------------------------------------------------------

    def _extract_preamble(self, tex: str) -> str:
        """Returns everything before \\begin{document}, or empty string if not found."""
        ...

    def _extract_body(self, tex: str) -> str:
        """Returns everything inside \\begin{document} ... \\end{document}."""
        ...

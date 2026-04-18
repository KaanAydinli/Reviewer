from __future__ import annotations

import difflib
import re


class ReviewAnnotator:
    """
    Produces the review_tex file from a clean converted_tex by injecting
    two layers of annotations:

    Layer 1 — Structural changes (preamble only, always added):
        % CHANGED: \\documentclass[sigconf]{acmart}  →  \\documentclass[conference]{IEEEtran}
        % CHANGED: removed \\usepackage{acmart}
        % CHANGED: added \\usepackage{cite}

    Layer 2 — Content changes (body paragraphs, paragraph-level granularity):
        \\usepackage[draft]{changes}  injected into preamble
        \\replaced{%
        new paragraph text
        }{%
        original paragraph text
        }

    The user can switch \\usepackage[draft]{changes} → [final] to hide all
    content markers and produce a clean PDF instantly.
    """

    def annotate(
        self,
        converted_tex: str,
        original_tex: str,
    ) -> str:
        """
        Entry point. Produces the fully annotated review_tex string.

        Steps:
          1. Extract preambles and bodies from both documents
          2. Diff preambles → inject % CHANGED comments into converted preamble
          3. Inject \\usepackage[draft]{changes} before \\begin{document}
          4. Diff bodies paragraph by paragraph → wrap changed paragraphs
             with \\replaced{converted}{original}
          5. Reassemble: annotated preamble + annotated body + \\end{document}
        """
        original_preamble = self._extract_preamble(original_tex)
        converted_preamble = self._extract_preamble(converted_tex)
        original_body = self._extract_body(original_tex)
        converted_body = self._extract_body(converted_tex)

        annotated_preamble = self._annotate_preamble(converted_preamble, original_preamble)
        annotated_preamble = self._inject_changes_package(annotated_preamble)
        annotated_body = self._annotate_body(converted_body, original_body)

        return f"{annotated_preamble}\n\\begin{{document}}\n{annotated_body}\n\\end{{document}}\n"

    # ------------------------------------------------------------------
    # Preamble annotation (Layer 1)
    # ------------------------------------------------------------------

    def _annotate_preamble(
        self,
        converted_preamble: str,
        original_preamble: str,
    ) -> str:
        """
        Compares documentclass and usepackage lines between the original and
        converted preamble. Injects % CHANGED comments above affected lines
        in the converted preamble.

        Handles three cases:
          - documentclass changed  → % CHANGED: old  →  new  above the new line
          - package removed        → % CHANGED: removed \\usepackage{...} comment block
          - package added          → % CHANGED: added \\usepackage{...} above the new line
        """
        original_dc = self._extract_documentclass(original_preamble)
        converted_dc = self._extract_documentclass(converted_preamble)
        original_packages = self._extract_packages(original_preamble)
        converted_packages = self._extract_packages(converted_preamble)

        removed = original_packages - converted_packages
        added = converted_packages - original_packages

        lines = converted_preamble.splitlines(keepends=True)
        result: list[str] = []

        # Prepend removed package comments at the top of the preamble
        for pkg in sorted(removed):
            result.append(f"% CHANGED: removed \\usepackage{{{pkg}}}\n")

        for line in lines:
            stripped = line.strip()

            # documentclass changed
            if stripped.startswith("\\documentclass") and original_dc and converted_dc:
                if original_dc != converted_dc:
                    result.append(
                        f"% CHANGED: {original_dc}  →  {converted_dc.strip()}\n"
                    )

            # added package
            pkg_match = re.match(r"\\usepackage(?:\[.*?\])?\{(.+?)\}", stripped)
            if pkg_match and pkg_match.group(1) in added:
                result.append(f"% CHANGED: added \\usepackage{{{pkg_match.group(1)}}}\n")

            result.append(line)

        return "".join(result)

    def _inject_changes_package(self, preamble: str) -> str:
        """
        Inserts \\usepackage[draft]{changes} into the preamble immediately
        before the last line (so it ends up just before \\begin{document}
        is appended by the caller). If the changes package is already present,
        leaves it untouched.
        """
        if "\\usepackage" in preamble and "changes" in preamble:
            return preamble
        return (
            preamble.rstrip()
            + "\n\\usepackage[draft]{changes}"
            + "  % remove [draft] → [final] to accept all changes\n"
        )

    # ------------------------------------------------------------------
    # Body annotation (Layer 2)
    # ------------------------------------------------------------------

    def _annotate_body(
        self,
        converted_body: str,
        original_body: str,
    ) -> str:
        """
        Splits both bodies into paragraphs (blocks separated by blank lines),
        normalises each paragraph for comparison, then uses
        difflib.SequenceMatcher to find changed blocks.

        Equal paragraphs are kept verbatim from the converted body.
        Changed paragraphs are wrapped with \\replaced{converted}{original}.
        """
        converted_paras = self._split_paragraphs(converted_body)
        original_paras = self._split_paragraphs(original_body)

        converted_norm = [self._normalize(p) for p in converted_paras]
        original_norm = [self._normalize(p) for p in original_paras]

        matcher = difflib.SequenceMatcher(None, original_norm, converted_norm, autojunk=False)

        result: list[str] = []
        for opcode, i1, i2, j1, j2 in matcher.get_opcodes():
            if opcode == "equal":
                for para in converted_paras[j1:j2]:
                    result.append(para)
            else:
                original_block = "\n\n".join(original_paras[i1:i2])
                converted_block = "\n\n".join(converted_paras[j1:j2])
                result.append(self._wrap_replaced(converted_block, original_block))

        return "\n\n".join(result)

    def _wrap_replaced(self, converted: str, original: str) -> str:
        """
        Wraps converted and original text in a \\replaced{}{} command.
        Uses the multi-line form so long paragraphs remain readable.
        Empty strings are replaced with a placeholder so the command
        remains valid LaTeX (\\replaced{} and \\deleted{} need non-empty args
        for some versions of the changes package).
        """
        new = converted.strip() or "~"
        old = original.strip() or "~"
        return f"\\replaced{{%\n{new}\n}}{{%\n{old}\n}}"

    # ------------------------------------------------------------------
    # Paragraph splitting
    # ------------------------------------------------------------------

    def _split_paragraphs(self, text: str) -> list[str]:
        """
        Splits text into paragraphs at one or more consecutive blank lines.
        Strips leading/trailing whitespace from the whole text first,
        then returns non-empty paragraph strings.
        """
        blocks = re.split(r"\n{2,}", text.strip())
        return [b.strip() for b in blocks if b.strip()]

    def _normalize(self, text: str) -> str:
        """
        Normalises a paragraph for comparison:
          - Collapse all whitespace sequences (including newlines) to a single space
          - Strip leading/trailing whitespace
        This makes the diff insensitive to line wrapping and indentation.
        """
        return re.sub(r"\s+", " ", text).strip()

    # ------------------------------------------------------------------
    # Helpers
    # ------------------------------------------------------------------

    def _extract_preamble(self, tex: str) -> str:
        """Returns everything before \\begin{document}, stripped of trailing whitespace."""
        idx = tex.find(r"\begin{document}")
        if idx == -1:
            return tex.strip()
        return tex[:idx].rstrip()

    def _extract_body(self, tex: str) -> str:
        """
        Returns the content inside \\begin{document} ... \\end{document}.
        Returns the full tex string if the markers are not found.
        """
        start = tex.find(r"\begin{document}")
        end = tex.find(r"\end{document}")
        if start == -1 or end == -1:
            return tex
        return tex[start + len(r"\begin{document}"):end]

    def _extract_documentclass(self, preamble: str) -> str | None:
        """Extracts the full \\documentclass line from a preamble, or None."""
        for line in preamble.splitlines():
            if line.strip().startswith("\\documentclass"):
                return line.strip()
        return None

    def _extract_packages(self, preamble: str) -> set[str]:
        """
        Extracts package names from all \\usepackage lines in the preamble.
        Handles both \\usepackage{pkg} and \\usepackage[opts]{pkg}.
        Returns a set of package name strings.
        """
        packages: set[str] = set()
        for line in preamble.splitlines():
            match = re.match(r"\s*\\usepackage(?:\[.*?\])?\{(.+?)\}", line)
            if match:
                packages.add(match.group(1).strip())
        return packages

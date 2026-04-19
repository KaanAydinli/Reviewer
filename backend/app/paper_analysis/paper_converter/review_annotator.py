from __future__ import annotations

import difflib
import re


class ReviewAnnotator:
    """
    Produces the review_tex file from a clean converted_tex by injecting
    two layers of comment-based annotations:

    Layer 1 — Structural changes (preamble only, always added):
        % CHANGED: \\documentclass[sigconf]{acmart}  →  \\documentclass[conference]{IEEEtran}
        % CHANGED: removed \\usepackage{acmart}
        % CHANGED: added \\usepackage{cite}

    Layer 2 — Content changes (body paragraphs, section-level matching):
        % CHANGED: block below differs from original
        % WAS: original paragraph text
        new paragraph text

    Comment-based annotation is used throughout — no LaTeX package required,
    no brace-counting issues with environments, and the markers are easy to
    parse programmatically for further processing.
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
          3. Diff bodies at section granularity → inject % CHANGED / % WAS comments
             around changed paragraph blocks
          4. Reassemble: annotated preamble + annotated body + \\end{document}
        """
        original_preamble = self._extract_preamble(original_tex)
        converted_preamble = self._extract_preamble(converted_tex)
        original_body = self._extract_body(original_tex)
        converted_body = self._extract_body(converted_tex)

        annotated_preamble = self._annotate_preamble(converted_preamble, original_preamble)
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

    # ------------------------------------------------------------------
    # Body annotation (Layer 2)
    # ------------------------------------------------------------------

    def _annotate_body(
        self,
        converted_body: str,
        original_body: str,
    ) -> str:
        """
        Annotates the document body at section granularity:
          1. Split both bodies at \\section boundaries
          2. Match sections by normalised title
          3. Paragraph-level diff only within matched sections
          4. Pre-section content (author blocks, abstract, \\maketitle) is
             diffed at paragraph level so changes like author removal appear
             as % WAS: markers in the review output

        Unmatched converted sections (added by conversion) pass through unchanged.
        """
        converted_sections = self._split_into_sections(converted_body)
        original_sections = self._split_into_sections(original_body)

        # Fallback: no \section commands in either document — diff the whole
        # body at paragraph level (handles short papers and unit-test fixtures)
        if not converted_sections and not original_sections:
            return self._annotate_paragraphs(converted_body, original_body)

        original_by_title = {
            self._section_title_key(header): body
            for header, body in original_sections
        }

        # Diff pre-section content (title, author blocks, abstract, maketitle)
        # so that changes like author removal show up as % WAS: markers.
        result: list[str] = []
        conv_presection = self._extract_presection(converted_body)
        orig_presection = self._extract_presection(original_body)
        if conv_presection or orig_presection:
            annotated_presection = self._annotate_paragraphs(conv_presection, orig_presection)
            if annotated_presection:
                result.append(annotated_presection)

        for header, conv_body in converted_sections:
            title_key = self._section_title_key(header)
            orig_body = original_by_title.get(title_key)
            if orig_body is not None:
                annotated = self._annotate_paragraphs(conv_body, orig_body)
            else:
                annotated = conv_body
            result.append(f"{header}\n\n{annotated}" if annotated else header)

        return "\n\n".join(result)

    def _annotate_paragraphs(
        self,
        converted_body: str,
        original_body: str,
    ) -> str:
        """
        Paragraph-level diff between two section bodies.
        Equal paragraphs kept verbatim; changed paragraphs annotated via
        _wrap_replaced() using % CHANGED / % WAS: comment markers.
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

    def _extract_presection(self, body: str) -> str:
        """
        Returns the content before the first \\section command (e.g. title,
        author blocks, abstract, maketitle). Returns an empty string if the
        body starts with a \\section immediately.
        """
        match = re.search(r"\\section\*?\{[^}]+\}", body)
        if match:
            return body[:match.start()].strip()
        return ""

    def _split_into_sections(self, body: str) -> list[tuple[str, str]]:
        """
        Splits a document body at \\section (and \\section*) boundaries.
        Returns a list of (header, body) tuples in document order.
        Pre-section content (before the first \\section) is discarded —
        it is structural/venue-specific, not prose content.
        """
        pattern = re.compile(r"(\\section\*?\{[^}]+\})")
        parts = pattern.split(body.strip())
        # parts = [pre-section-content, header1, body1, header2, body2, ...]
        # Skip parts[0] (pre-section content)
        sections: list[tuple[str, str]] = []
        i = 1
        while i < len(parts) - 1:
            header = parts[i].strip()
            section_body = parts[i + 1].strip()
            sections.append((header, section_body))
            i += 2
        return sections

    def _section_title_key(self, header: str) -> str:
        """
        Extracts and normalises the title from a \\section{...} header line
        so sections can be matched between converted and original regardless
        of minor whitespace or case differences.
        """
        match = re.search(r"\\section\*?\{([^}]+)\}", header)
        return self._normalize(match.group(1)) if match else self._normalize(header)

    def _wrap_replaced(self, converted: str, original: str) -> str:
        """
        Annotates a changed block with % CHANGED comment markers.

        Uses comment-based annotation throughout — no LaTeX package required,
        no brace-counting issues with environments, and markers are easy to
        parse programmatically for further processing.
        """
        new = converted.strip() or "~"
        old = original.strip() or "~"
        old_commented = "\n".join(f"% WAS: {line}" for line in old.splitlines())
        return f"% CHANGED: block below differs from original\n{old_commented}\n{new}"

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

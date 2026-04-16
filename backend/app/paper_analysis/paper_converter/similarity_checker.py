from __future__ import annotations

import re

from ..models.latex_object import LatexEnvironment, LatexObject, LatexText
from ..models.paper import Paper
from ..parser.latex_parser import LatexParser


class SimilarityChecker:
    """
    Computes a document-level word-overlap similarity score between the
    original paper and a converted .tex string.

    Strategy:
      1. Extract all LatexText nodes from the original paper's section bodies
         (already parsed — no re-parsing needed)
      2. Parse the converted .tex, find the document body, extract all
         LatexText nodes
      3. Tokenise both into lowercase word sets
      4. Return Jaccard similarity: |intersection| / |union|

    Only LatexText nodes are compared — LaTeX commands, environments, and
    argument syntax are excluded. This ensures structural changes required
    by the target venue (new \\documentclass, different \\begin{} wrappers)
    do not affect the score. The score reflects prose content integrity only.
    """

    def check(self, paper: Paper, converted_tex: str) -> float:
        """
        Entry point. Returns a document-level similarity score (0.0–1.0).

        1.0 means the converted document contains exactly the same words as
        the original. 0.0 means no words in common.
        """
        original_words = self._words_from_paper(paper)
        converted_words = self._words_from_tex(converted_tex)
        return self._jaccard(original_words, converted_words)

    # ------------------------------------------------------------------
    # Word extraction — original paper
    # ------------------------------------------------------------------

    def _words_from_paper(self, paper: Paper) -> set[str]:
        """
        Collects words from all section bodies in the parsed paper.
        Uses Section.body.value (list[LatexObject]) directly — no re-parsing.
        """
        nodes: list[LatexObject] = []
        for section in paper.sections.value:
            nodes.extend(section.body.value or [])
        return self._tokenize_nodes(nodes)

    # ------------------------------------------------------------------
    # Word extraction — converted .tex
    # ------------------------------------------------------------------

    def _words_from_tex(self, tex: str) -> set[str]:
        """
        Parses converted_tex with LatexParser, extracts the document body
        (inside \\begin{document} ... \\end{document}), and collects words
        from all LatexText nodes in that body.
        """
        tree = LatexParser().parse(tex)
        body = self._document_body(tree)
        return self._tokenize_nodes(body)

    def _document_body(self, nodes: list[LatexObject]) -> list[LatexObject]:
        """
        Returns the children of the \\begin{document} environment.
        Falls back to the full node list if no document environment is found.
        """
        for node in nodes:
            if isinstance(node, LatexEnvironment) and node.name == "document":
                return node.children
        return nodes

    # ------------------------------------------------------------------
    # LatexText collection
    # ------------------------------------------------------------------

    def _collect_text_nodes(self, nodes: list[LatexObject]) -> list[LatexText]:
        """
        Recursively walks a LatexObject tree and returns all LatexText nodes.
        Descends into LatexEnvironment children so text inside figures,
        equations, and other environments is included.
        """
        result: list[LatexText] = []
        for node in nodes:
            if isinstance(node, LatexText):
                result.append(node)
            elif isinstance(node, LatexEnvironment):
                result.extend(self._collect_text_nodes(node.children))
        return result

    def _tokenize_nodes(self, nodes: list[LatexObject]) -> set[str]:
        """
        Collects all LatexText nodes from the tree and tokenises their
        content into a set of lowercase words (alpha only, length >= 2).
        """
        words: set[str] = set()
        for text_node in self._collect_text_nodes(nodes):
            words.update(self._tokenize(text_node.content))
        return words

    # ------------------------------------------------------------------
    # Tokenisation
    # ------------------------------------------------------------------

    def _tokenize(self, text: str) -> list[str]:
        """
        Splits text into lowercase alphabetic words of length >= 2.
        Strips punctuation and numbers — only prose words are compared.
        """
        return [w for w in re.findall(r"[a-zA-Z]{2,}", text.lower())]

    # ------------------------------------------------------------------
    # Scoring
    # ------------------------------------------------------------------

    def _jaccard(self, a: set[str], b: set[str]) -> float:
        """
        Jaccard similarity: |a ∩ b| / |a ∪ b|.
        Returns 1.0 when both sets are empty (nothing to compare → no change).
        Returns 0.0 when one set is empty and the other is not.
        """
        if not a and not b:
            return 1.0
        union = a | b
        if not union:
            return 1.0
        return len(a & b) / len(union)

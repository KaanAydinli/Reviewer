from __future__ import annotations

from ...models.enums import SectionType, Severity
from ...models.latex_object import LatexCommand, LatexEnvironment, LatexObject
from ...models.reports import RuleResult, Violation
from ...models.rules import CheckContext, FormatRule

_BIBLIOGRAPHY_COMMANDS = frozenset({"bibliography", "printbibliography", "addbibresource"})
_ABSTRACT_ENVIRONMENTS = frozenset({"abstract", "IEEEabstract", "frontmatter"})


class SectionRule(FormatRule):
    """
    Validates paper sections against FormatSpec section requirements.

    Checks:
      1. Missing required section              -> ERROR
      2. Section order violation               -> WARNING
      3. Duplicate section of the same type   -> WARNING
    """

    def __init__(self) -> None:
        super().__init__(
            rule_id=self.__class__.__name__,
            description="Validates required sections and their order against venue requirements",
        )

    def check(self, context: CheckContext) -> RuleResult:
        spec = context.venue_profile.format_spec
        sections = context.paper.sections.value or []
        violations: list[Violation] = []

        actual_titles = [
            (section.title.value or "").strip().lower()
            for section in sections
            if (section.title.value or "").strip()
        ]

        actual_title_set = set(actual_titles)
        tree = context.paper.tree.value or []
        has_bib_command = self._has_bibliography_command(tree)
        has_abstract_env = self._has_abstract_environment(tree)

        for required_title in spec.required_sections:
            normalized_required = required_title.strip().lower()
            if not normalized_required or normalized_required in actual_title_set:
                continue
            # "references" / "bibliography" satisfied by \bibliography{} or \printbibliography
            if normalized_required in {"references", "bibliography"} and has_bib_command:
                continue
            # "abstract" satisfied by any known abstract environment in the tree
            if normalized_required == "abstract" and (has_abstract_env or context.paper.has_section(SectionType.ABSTRACT)):
                continue
            violations.append(Violation(
                rule_id=self.rule_id,
                severity=Severity.ERROR,
                message=f"Required section '{normalized_required}' is missing.",
                suggestion=f"Add a section titled '{normalized_required}'.",
            ))

        # "unsectioned content" is a synthetic name assigned by the parser to
        # pre-section content — it is never a real author-chosen title, so
        # duplicates of it are not meaningful violations.
        seen_titles: set[str] = set()
        # Maps normalized title -> the second (duplicate) section for stable line reporting.
        duplicate_sections: dict[str, object] = {}
        for section in sections:
            title = (section.title.value or "").strip().lower()
            if not title or title == "unsectioned content":
                continue
            if title in seen_titles and title not in duplicate_sections:
                duplicate_sections[title] = section
            else:
                seen_titles.add(title)

        for title in sorted(duplicate_sections):
            sec = duplicate_sections[title]
            violations.append(Violation(
                rule_id=self.rule_id,
                severity=Severity.WARNING,
                message=f"Duplicate section title '{title}' detected.",
                suggestion=f"Merge or rename repeated section '{title}'.",
                start_line=sec.start_line,
                end_line=sec.end_line,
            ))

        title_to_lines: dict[str, tuple[int, int]] = {
            (s.title.value or "").strip().lower(): (s.start_line, s.end_line)
            for s in sections
            if (s.title.value or "").strip()
        }
        violations.extend(self._check_section_order(spec.section_order, actual_titles, title_to_lines))

        passed = not any(v.severity == Severity.ERROR for v in violations)
        return RuleResult(rule_id=self.rule_id, passed=passed, violations=violations)

    @staticmethod
    def _has_bibliography_command(nodes: list[LatexObject]) -> bool:
        for node in nodes:
            if isinstance(node, LatexCommand) and node.name in _BIBLIOGRAPHY_COMMANDS:
                return True
            children = getattr(node, "children", None)
            if children and SectionRule._has_bibliography_command(children):
                return True
        return False

    @staticmethod
    def _has_abstract_environment(nodes: list[LatexObject]) -> bool:
        for node in nodes:
            if isinstance(node, LatexEnvironment) and node.name in _ABSTRACT_ENVIRONMENTS:
                return True
            children = getattr(node, "children", None)
            if children and SectionRule._has_abstract_environment(children):
                return True
        return False

    def _check_section_order(
        self,
        expected_order: list[str],
        actual_titles: list[str],
        title_to_lines: dict[str, tuple[int, int]],
    ) -> list[Violation]:
        normalized_expected = [
            title.strip().lower()
            for title in expected_order
            if title.strip()
        ]
        if not normalized_expected:
            return []

        positions = {title: index for index, title in enumerate(actual_titles)}
        present_expected = [title for title in normalized_expected if title in positions]

        violations: list[Violation] = []
        for earlier_index, earlier_title in enumerate(present_expected):
            for later_title in present_expected[earlier_index + 1:]:
                if positions[earlier_title] > positions[later_title]:
                    lines = title_to_lines.get(earlier_title)
                    violations.append(Violation(
                        rule_id=self.rule_id,
                        severity=Severity.WARNING,
                        message=(
                            f"Section order violation: '{earlier_title}' should appear "
                            f"before '{later_title}'."
                        ),
                        suggestion=(
                            f"Reorder sections so '{earlier_title}' comes before "
                            f"'{later_title}'."
                        ),
                        start_line=lines[0] if lines else None,
                        end_line=lines[1] if lines else None,
                    ))
                    return violations

        return violations

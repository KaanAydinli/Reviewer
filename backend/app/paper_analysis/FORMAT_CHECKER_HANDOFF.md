# Format Checker — Codex Handoff

## What was built (completed)

### 1. `models/paper_format.py` — `PaperFormat`

Holds everything `FormatParser` extracts from a LaTeX document. Fields:

```python
document_class: ParsedField[str | None]    # "IEEEtran", "acmart", etc.
class_options:  ParsedField[list[str]]     # ["conference", "a4paper"]
packages:       ParsedField[list[str]]     # all \usepackage names (flat list)
font_size_pt:   ParsedField[int | None]    # derived from class_options (10/11/12)
column_count:   ParsedField[int | None]    # derived from twocolumn/onecolumn option
paper_size:     ParsedField[str | None]    # derived from a4paper/letterpaper etc.

# Override detection flags — True if the author used a forbidden layout hack
has_geometry_override:     bool   # \geometry{...}
has_margin_setlength:      bool   # \setlength{\textwidth/\oddsidemargin/...}{...}
has_line_spacing_override: bool   # \linespread, \doublespacing, \setstretch
has_negative_vspace:       bool   # \vspace{-...}
has_fontsize_override:     bool   # \fontsize or \renewcommand{\normalsize}{...}
```

**Key design decision:** `FormatParser` NEVER infers class-implied defaults.
If `IEEEtran` doesn't list `10pt` in options, `font_size_pt.value = None`.
The checker rule resolves that implication. Parser stays factual.

**Key design decision:** `has_*` flags only fire for globally-scoped override
commands. Font variation inside `\begin{abstract}`, `\maketitle`, `\footnote`
etc. is class-defined behaviour — NOT flagged.

---

### 2. `models/specs.py` — New `FormatSpec` fields

All DB-populated via connector, never hardcoded:

```python
# Document class
required_document_class: str | None        # None = don't enforce
required_class_options:  list[str]         # must be present
forbidden_class_options: list[str]         # must NOT be present
allowed_class_options:   list[str]         # explicitly whitelisted options

# Packages
required_packages: list[str]
forbidden_packages: list[str]

# Layout (None = don't enforce)
required_font_size_pt:   int | None
required_column_count:   int | None
required_paper_size:     str | None

# Override permissions (True = allowed, False = violation)
allow_geometry_override:     bool = True
allow_margin_setlength:      bool = True
allow_line_spacing_override: bool = True
allow_negative_vspace:       bool = True
allow_fontsize_override:     bool = True
```

**Key design decision for `allowed_class_options`:**
The venue admin must EXPLICITLY whitelist options. If `allowed_class_options`
is empty AND the paper has an option not in `required_class_options` → WARNING.
Rationale: we derive venue info from templates, so we can never be sure what
extra options are truly safe. Conservative by default.

Option severity logic in `DocumentClassRule`:
1. Wrong class name → ERROR (stop, skip option checks)
2. Missing required option → ERROR
3. Forbidden option present → ERROR
4. Option not in `required` or `allowed` → WARNING

---

### 3. `parser/format_parser.py` — `FormatParser`

Extracts `PaperFormat` from `LatexObject` tree. Entry point:

```python
fmt, issues = FormatParser().parse(nodes)
```

Lookup tables live in `parser/constants.py`:
- `FONT_SIZE_OPTIONS: dict[str, int]` — "10pt" → 10, etc.
- `COLUMN_OPTIONS: dict[str, int]` — "twocolumn" → 2, "onecolumn" → 1
- `PAPER_SIZE_OPTIONS: frozenset[str]` — a4paper, letterpaper, etc.
- `MARGIN_LENGTHS: frozenset[str]` — textwidth, oddsidemargin, etc.
- `LINE_SPACING_COMMANDS: frozenset[str]` — linespread, doublespacing, etc.

Wired into `PaperParser.parse()` — runs after citations, result stored in `paper.paper_format`.

---

### 4. Test fixtures — 7 real venue templates

Located in `backend/tests/paper_analysis/fixtures/`:

| Folder | Class | Notable options/packages |
|--------|-------|--------------------------|
| `fp_ieee/` | `IEEEtran` | `conference`, `a4paper` |
| `fp_acm/` | `acmart` | `sigconf`, `review` |
| `fp_lncs/` | `llncs` | `runningheads`, `a4paper` |
| `fp_neurips/` | `article` | `neurips_2023` package |
| `fp_icml/` | `article` | `icml2024` package |
| `fp_aaai/` | `aaai24` | `letterpaper` |
| `fp_acl/` | `article` | `11pt`, `acl` package |

29 unit tests in `backend/tests/paper_analysis/unit/test_format_parser.py` — all passing.

---

### 5. `format_checker/` — Skeleton (NOT YET IMPLEMENTED)

```
format_checker/
├── __init__.py
├── format_checker.py           ← orchestrator, run_check() raises NotImplementedError
└── rules/
    ├── __init__.py
    ├── document_class_rule.py  ← skeleton
    ├── package_rule.py         ← skeleton
    ├── layout_rule.py          ← skeleton
    ├── override_rule.py        ← skeleton
    ├── paper_length_rule.py    ← skeleton
    ├── section_rule.py         ← skeleton
    └── citation_style_rule.py  ← skeleton
```

All rules extend `FormatRule` → `Rule`. Each has `__init__` setting `rule_id` and
`description`. `check(context: CheckContext) -> RuleResult` raises `NotImplementedError`.

`FormatChecker.run_check(paper, venue_profile) -> FormatReport` raises `NotImplementedError`.

---

## What needs to be implemented next (in order)

### Rule 1: `DocumentClassRule`

Logic (already designed, needs coding):

```python
def check(self, context: CheckContext) -> RuleResult:
    spec = context.venue_profile.format_spec
    fmt = context.paper.paper_format
    violations = []

    if not spec.required_document_class:
        return RuleResult(rule_id=self.rule_id, passed=True, violations=[])

    actual_class = fmt.document_class.value

    # 1. Wrong class → ERROR, stop
    if actual_class != spec.required_document_class:
        violations.append(Violation(
            message=f"Document class '{actual_class}' does not match required '{spec.required_document_class}'.",
            severity=Severity.ERROR,
            rule_id=self.rule_id,
            suggestion=f"Change to \\documentclass{{{spec.required_document_class}}}",
        ))
        return RuleResult(rule_id=self.rule_id, passed=False, violations=violations)

    actual_options = set(fmt.class_options.value)

    # 2. Missing required options → ERROR each
    for opt in spec.required_class_options:
        if opt not in actual_options:
            violations.append(Violation(...ERROR...))

    # 3. Forbidden options → ERROR each
    for opt in spec.forbidden_class_options:
        if opt in actual_options:
            violations.append(Violation(...ERROR...))

    # 4. Unknown options → WARNING each
    known = set(spec.required_class_options) | set(spec.allowed_class_options)
    for opt in sorted(actual_options):
        if opt not in known and opt not in spec.forbidden_class_options:
            violations.append(Violation(...WARNING...))

    passed = not any(v.severity == Severity.ERROR for v in violations)
    return RuleResult(rule_id=self.rule_id, passed=passed, violations=violations)
```

### Rule 2: `PackageRule`

```python
# Missing required package → WARNING (not ERROR — paper may still compile)
# Forbidden package present → ERROR
```

### Rule 3: `LayoutRule`

```python
# Class-implied defaults to resolve when font_size_pt.value is None:
CLASS_IMPLIED_DEFAULTS = {
    "IEEEtran": {"font_size_pt": 10, "column_count": 2},
    "acmart":   {"font_size_pt": 10},   # column_count depends on format option (sigconf=2)
    "llncs":    {"font_size_pt": 10, "column_count": 1},
    "aaai24":   {"font_size_pt": 10, "column_count": 2},
    # article, neurips, icml → no implied defaults (depends on style package)
}
# acmart sigconf implies 2 columns — check class_options for sigconf/manuscript etc.
```

### Rule 4: `OverrideRule`

```python
# For each (has_flag, allow_flag, label) pair:
OVERRIDE_PAIRS = [
    ("has_geometry_override",     "allow_geometry_override",     "\\geometry"),
    ("has_margin_setlength",      "allow_margin_setlength",      "\\setlength on margin lengths"),
    ("has_line_spacing_override", "allow_line_spacing_override", "line spacing commands"),
    ("has_negative_vspace",       "allow_negative_vspace",       "\\vspace with negative value"),
    ("has_fontsize_override",     "allow_fontsize_override",     "\\fontsize / \\renewcommand{\\normalsize}"),
]
# If getattr(fmt, has_flag) and not getattr(spec, allow_flag) → ERROR
```

### Rule 5: `PaperLengthRule`

```python
# page_count.value > spec.max_pages → ERROR
# word_count.value > spec.max_words → ERROR
# Skip if spec field is None (not enforced)
# word_count already computed by PaperParser respecting include_* flags
```

### Rule 6: `SectionRule`

```python
# spec.required_sections is list[str] (lowercase section titles)
# Compare against [s.title.lower() for s in paper.sections.value]
# Missing required section → ERROR
# Section order violation (spec.section_order vs actual order) → WARNING
# Duplicate section type → WARNING
```

### Rule 7: `CitationStyleRule`

```python
# paper.metadata.citation_style.value is the detected \bibliographystyle{} name
# spec.accepted_styles is list[CitationStyle], each with bibliography_names: list[str]
# Flatten all bibliography_names across accepted_styles into one set
# If detected style not in that set → ERROR
# If no citation style detected → WARNING
```

### `FormatChecker.run_check()`

```python
def run_check(self, paper: Paper, venue_profile: VenueProfile) -> FormatReport:
    context = CheckContext(paper=paper, venue_profile=venue_profile)
    rules = [
        DocumentClassRule(),
        PackageRule(),
        LayoutRule(),
        OverrideRule(),
        PaperLengthRule(),
        SectionRule(),
        CitationStyleRule(),
    ]
    results = [rule.check(context) for rule in rules]
    all_violations = [v for r in results for v in r.violations]
    is_compliant = not any(
        v.severity in (Severity.ERROR, Severity.WARNING) for v in all_violations
    )
    passed_count = sum(1 for r in results if r.passed)
    return FormatReport(
        rule_results=results,
        violations=all_violations,
        total_rules_checked=len(results),
        passed_rules_count=passed_count,
        failed_rules_count=len(results) - passed_count,
        is_compliant=is_compliant,
        summary=f"{passed_count}/{len(results)} rules passed — {'compliant' if is_compliant else 'non-compliant'}.",
    )
```

---

## Coding conventions (must follow)

- `from __future__ import annotations` at top of every file
- `@dataclass(slots=True)` on all models
- Rules are stateless — all context via `CheckContext(paper, venue_profile)`
- `passed = not any(v.severity == Severity.ERROR for v in violations)` — WARNING does not fail a rule
- Never hardcode venue names or class names in rule logic — read from `FormatSpec`
- `is_compliant = True` when no ERROR or WARNING violations (INFO only = acceptable)

---

## File locations

```
backend/app/paper_analysis/
├── models/
│   ├── paper_format.py         ← PaperFormat (COMPLETE)
│   └── specs.py                ← FormatSpec with new fields (COMPLETE)
├── parser/
│   ├── format_parser.py        ← FormatParser (COMPLETE, 29 tests passing)
│   └── constants.py            ← lookup tables for FormatParser
├── format_checker/
│   ├── format_checker.py       ← FormatChecker skeleton (IMPLEMENT)
│   └── rules/
│       ├── document_class_rule.py   ← IMPLEMENT FIRST
│       ├── package_rule.py          ← IMPLEMENT SECOND
│       ├── layout_rule.py           ← IMPLEMENT THIRD
│       ├── override_rule.py         ← IMPLEMENT FOURTH
│       ├── paper_length_rule.py     ← IMPLEMENT FIFTH
│       ├── section_rule.py          ← IMPLEMENT SIXTH
│       └── citation_style_rule.py   ← IMPLEMENT SEVENTH
└── tests/paper_analysis/
    ├── fixtures/fp_*/main.tex       ← 7 venue templates
    └── unit/test_format_parser.py   ← 29 tests (all passing)
```

---

## Branch

Currently on `feature/format-checker`. PR target: `feature/format-parser`.

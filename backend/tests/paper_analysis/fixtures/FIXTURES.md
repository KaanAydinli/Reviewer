# Test Fixtures — Paper Analysis

Fixtures are grouped by what layer or behaviour they primarily test.
Each fixture has a description, what it covers, and expected issues or outcomes.

---

## Group 1 — Project Loader (`OverleafProjectLoader`)

These fixtures test file discovery, classification, and main-tex detection.
They are used by `test_project_loader.py`.

### minimal_paper
**Covers:** Happy path — single `.tex` + `.bib`, clean UTF-8.
**Expected:** `success=True`, no issues, one MAIN_TEX file, one BIB file.

### multi_file_paper
**Covers:** `\input` resolution across subdirectories.
**Expected:** `success=True`, sections and references present after inlining sub-files.

### no_main_tex
**Covers:** Project with no `\documentclass` in any file.
**Expected:** For a single `.tex` project, loader falls back to that file as main, returns `success=True`, and emits one `WARNING`.

### multiple_main_tex
**Covers:** Two files both containing `\documentclass` — ambiguous main.
**Expected:** Auto-detection returns `success=False` with multiple main-file candidates; explicit `main_file="main.tex"` succeeds.

### empty_paper
**Covers:** Valid `\documentclass` + `\begin{document}` but empty body.
**Expected:** Loader succeeds; downstream parser returns low-confidence fields.

### deeply_nested
**Covers:** `\input` chain two levels deep: `main.tex` → `chapters/body.tex` → `chapters/sections/details.tex`.
**Expected:** Recursive path resolution works; all content present in flattened tree.

### non_utf8
**Covers:** `.tex` file encoded in latin-1 — special characters in author names (é, í, ü).
**Expected:** Loader falls back to latin-1, characters preserved, no crash.

---

## Group 2 — LatexParser (tree builder)

These fixtures test the recursive descent parser that converts raw `.tex` content
into a `LatexObject` tree. Used by `test_latex_parser.py`.

### multiline_author
**Covers:** Command argument spanning multiple lines (`\author{\n  Name1 \\\\\n  Name2\n}`).
**Expected:** Brace-depth tracking captures the full multi-line value as one arg.

### nested_braces
**Covers:** Nested `{...}` inside an argument (`\author{Name {\small Uni}}`).
**Expected:** Depth counter does not close the outer arg at the inner `}`.

### starred_sections
**Covers:** Starred commands (`\section*`, `\subsection*`) parsed as a single name.
**Expected:** `cmd.name == "section*"` — not split into `section` + stray `*`.

### acm_style
**Covers:** ACM-specific commands with multiple required args and nested sub-commands inside `\affiliation{...}`.
**Expected:** `\acmConference` yields three separate args; `\affiliation` stores raw block for MetadataParser.
**Extra:** See [acm_style/report.md](acm_style/report.md) for a detailed parse walkthrough.

### natbib_citations
**Covers:** All natbib citation variants; `\citep[pre][post]{key}` with two optional args.
**Expected:** All citation commands classified as `CITATION`; optional args split correctly.

### no_document_env
**Covers:** Sub-file with no `\begin{document}` — top-level nodes returned directly.
**Expected:** No `document` environment node at the root; sections parsed normally.

### sibling_environments
**Covers:** Multiple environments at the same nesting level (two `equation`, one `figure`, one `table`).
**Expected:** Each `\begin`/`\end` pair produces a separate `LatexEnvironment` node.

### heavy_comments
**Covers:** Comment lines, inline trailing comments, and a fully commented-out `\begin{abstract}` block.
**Expected:** No text from any comment line appears in the tree; real `abstract` environment is present.

### newline_before_arg
**Covers:** Whitespace (including a newline) between a command name and its argument — valid LaTeX.
**Expected:** Whitespace is skipped; args captured correctly regardless of line break.

### custom_commands
**Covers:** User-defined commands (`\newcommand`, `\newtheorem`, `\myabbr`, `\proj`) not in `COMMAND_TYPE_MAP`.
**Expected:** Unknown commands fall back to `OTHER`; `\newtheorem` classified as `STRUCTURAL`.

### metadata_standard
**Covers:** Standard metadata extraction from `\title{...}` and a mixed `\author{...}` block using both comma separation and `\and`.
**Expected:** Exact title extraction; three authors parsed as Alice Smith, Demir Kandemir, and Bob Jones.

### metadata_ieee
**Covers:** IEEE-style author extraction from `\IEEEauthorblockN` / `\IEEEauthorblockA` embedded inside a raw `\author{...}` argument.
**Expected:** Title extracted; three authors parsed with shared affiliation for the first block and a separate affiliation for the second block.

### metadata_no_explicit_metadata
**Covers:** Metadata fallback paths when no explicit `\title` or `\author` command exists.
**Expected:** Title can fall back to the supplied project name; lab-author fallback can detect surnames from raw text with low confidence.

### metadata_surname_first
**Covers:** Standard `\author{...}` parsing for surname-first input (`Lastname, Firstname`).
**Expected:** Parsed as a single author rather than split into two people.

### metadata_title_in_document
**Covers:** Non-standard placement of `\title{...}` and `\author{...}` inside the `document` environment.
**Expected:** MetadataParser still finds them because it walks the full tree depth-first.

### metadata_multiple_titles
**Covers:** Duplicate `\title{...}` commands in source order.
**Expected:** The first title wins.

### metadata_acm_partial
**Covers:** ACM-style metadata where one author has `\affiliation{...}` but no `\email{...}`, and another has neither.
**Expected:** Both authors are extracted without crashing; missing fields stay empty.

### metadata_explicit_authors_with_lab_text
**Covers:** Explicit `\author{...}` plus matching lab-member surname in surrounding text.
**Expected:** Standard author extraction wins; lab fallback must not override explicit authors.

### metadata_empty_author
**Covers:** Explicit but empty `\author{}` command.
**Expected:** No crash; author list remains empty.

### metadata_standard_linebreak_authors
**Covers:** Standard LaTeX author block using `\\` as the separator instead of `\and`.
**Expected:** Two authors are extracted from one `\author{...}` block.

### metadata_acm_raw_affiliation
**Covers:** ACM-style `\affiliation{...}` with plain text rather than nested `\institution{...}`.
**Expected:** Raw affiliation text is preserved as the author affiliation.

### metadata_lab_duplicate_surname_names
**Covers:** Lab fallback where two members share a surname but both full names appear in the text.
**Expected:** Both members are returned because there is name-level evidence for each.

### metadata_lab_duplicate_surname_only
**Covers:** Lab fallback where two members share a surname and only the surname appears in the text.
**Expected:** Only one minimal fallback author is returned because the evidence is surname-only.

### citation_style_bibliographystyle
**Covers:** `\bibliographystyle{ieeetr}` — most explicit citation style signal.
**Expected:** `citation_style.value == "ieeetr"`, confidence 1.0.

### citation_style_biblatex_with_style
**Covers:** `\usepackage[style=authoryear]{biblatex}` — biblatex with explicit style option.
**Expected:** `citation_style.value == "authoryear"`, confidence 0.9.

### citation_style_biblatex_no_style
**Covers:** `\usepackage{biblatex}` with no style option — default biblatex.
**Expected:** `citation_style.value == "biblatex"`, confidence 0.7.

### citation_style_natbib
**Covers:** `\usepackage{natbib}` with no `\bibliographystyle` present.
**Expected:** `citation_style.value == "natbib"`, confidence 0.7.

### citation_style_ieeetran
**Covers:** `\documentclass{IEEEtran}` with no explicit bibliography style.
**Expected:** `citation_style.value == "ieee"`, confidence 0.6.

### citation_style_acmart
**Covers:** `\documentclass[sigconf]{acmart}` with no explicit bibliography style.
**Expected:** `citation_style.value == "acm"`, confidence 0.6.

---

## Group 2b — SectionParser (`SectionParser`)

These fixtures test section boundary detection, type inference, and level assignment.
Used by `test_section_parser.py`.

### section_begin_abstract
**Covers:** `\begin{abstract}` environment, starred `\section*`, all four `SectionType` values, and correct ordering.
**Expected:** 5 sections in order — abstract (ABSTRACT), Introduction (INTRODUCTION), Methods (OTHER), Acknowledgements (OTHER, level 1), References (REFERENCES).

### section_hierarchy
**Covers:** Mixed `\section`, `\subsection`, `\subsubsection` producing their own Section objects with correct levels.
**Expected:** 5 sections total; levels 1, 2, 3, 2, 1 in order.

### section_in_figure
**Covers:** `\section` command nested inside a `\begin{figure}` environment — must be ignored.
**Expected:** Only 2 sections detected (Introduction and Conclusion); the section inside the figure is not picked up.

---

## Group 3 — Reference Parser (`ReferenceParser`)

These fixtures test `.bib` parsing, `\bibitem` parsing, edge cases, and missing references.
Used by `test_reference_parser.py` and `test_reference_parser_advanced.py`.

### minimal_paper *(shared)*
**Covers:** Standard `.bib` file — 2 entries, one `@article` and one `@inproceedings`.
**Expected:** 2 references; correct types, title, year, doi, venue, authors; `bib_item` populated; `source=BIB_FILE`.

### inline_references
**Covers:** `\bibitem` entries inside `thebibliography` — no `.bib` file.
**Expected:** 4 references; `source=BIBITEM`; `bib_item=None`; `raw_text` contains content.

### malformed_bib
**Covers:** `.bib` file with missing fields, duplicate keys, and an uncited entry.
**Expected:**
- Entry with no `author` → `authors=[]`
- Entry with no `year` → `year.value=None`, confidence 0.0
- Two entries with same key → both parsed as separate `Reference` objects

### missing_bibliography
**Covers:** `\cite{}` calls in the text but no `.bib` file and no `thebibliography` environment.
**Expected:** Empty reference list; `ParsingIssue` with `severity=WARNING` emitted.

### bib_nested_braces
**Covers:** Nested `{...}` inside field values for LaTeX capitalization protection (`{Deep}`), bare number year (`year = 2021`), empty `author = {}`.
**Expected:** Inner braces stripped from title/venue; bare year parsed as int; empty author yields `authors=[]`.

### bib_compound_authors
**Covers:** Compound surnames (`van der Berg`, `de la Cruz`) and a 5-author entry.
**Expected:** Compound surnames parsed as single surname token; all 5 authors extracted.

### bib_multi_file
**Covers:** Two separate `.bib` files (`refs_a.bib`, `refs_b.bib`) — references merged from both.
**Expected:** 2 references total, one from each file; all `source=BIB_FILE`.

### bib_thesis_website
**Covers:** `@phdthesis`, `@mastersthesis`, `@misc` (with URL/note), `@online` entry types.
**Expected:** Thesis entries → `THESIS`; online/misc entries → `WEBSITE`; raw `url`/`note` fields preserved in `bib_item.fields`.

### bib_edge_fields
**Covers:** Quoted BibTeX field values, `pages` extraction, and venue fallback to `publisher` when no `journal` or `booktitle` exists.
**Expected:** Quoted fields parse normally; `pages.value == "10--20"`; a book entry without journal/booktitle uses `publisher` as venue.

### bibitem_optional_label
**Covers:** `\bibitem[optional label]{key}` — optional display label before citation key.
**Expected:** Citation key correctly extracted from `args[0]` (required arg); optional label not used as key; 2 references.

### raw_inline_references
**Covers:** Plain-text entries inside `thebibliography` with no `\bibitem` markers.
**Expected:** No structured references are extracted; parser emits a `WARNING` that no references were found.

---

## Group 3b — Citation Parser (`CitationParser`)

These fixtures test citation extraction, multi-key splitting, command variant detection, and context capture.
Used by `test_citation_parser.py`.

### citation_multi_key
**Covers:** Single-key `\cite{key}`, two-key `\cite{key1, key2}`, and three-key `\cite{k1, k2, k3}`.
**Expected:** 6 total citations (1+2+3); multi-key citations share same `location`, `pre_text`, `post_text`; all keys extracted.

### citation_variants
**Covers:** All citation command types — `\cite`, `\citet`, `\citep`, `\parencite`, `\textcite`, `\citeauthor`, `\citeyear`.
**Expected:** 7 citations, one per command; all detected via `CommandType.CITATION` regardless of command name.

### citation_context
**Covers:** Citation at start of sentence (no preceding text node), citation at end of sentence, citation mid-sentence.
**Expected:** `pre_text`/`post_text` reflect adjacent `LatexText` content; citation at document start has no `pre_text`.

---

## Group 4 — Format Checker (`FormatChecker`)

These fixtures test structural validation rules against a `VenueProfile`.

### minimal_paper *(shared)*
**Covers:** All required sections present — happy path for format rules.

### missing_sections
**Covers:** Paper with no abstract and no introduction.
**Expected:**
- Format rule: required section `abstract` missing
- Format rule: required section `introduction` missing

### empty_paper *(shared)*
**Covers:** All format rules fail — nothing is present.
**Expected:** Title missing, authors missing, all required sections missing.

---

## Group 5 — Reference Checker Integration (`ReferenceChecker`)

These fixtures exercise end-to-end parsing plus reference validation.
Used by `integration/test_reference_checker_integration.py`.

### rc_bibitem_structured
**Covers:** Well-structured `\bibitem` entries with citation style declared and all cited keys present.
**Expected:** Report is compliant; 2 references are checked; no missing-key or citation-style violations.

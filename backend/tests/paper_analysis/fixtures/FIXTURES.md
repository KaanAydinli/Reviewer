# Test Fixtures — Paper Analysis

Each fixture represents a different input scenario for the parser and rule engine.
Expected issues are listed per fixture to guide test assertions.

---

## minimal_paper
**Description:** Clean, well-formed single-file paper with a .bib file.
**Expected issues:** None — this is the happy path baseline.

---

## multi_file_paper
**Description:** Paper split across multiple `.tex` files using `\input` directives.
**Expected issues:**
- None structurally — all sections and references are present
- Tests that `\input` resolution works correctly across subdirectories

---

## no_main_tex
**Description:** Project folder with no file containing `\documentclass`.
**Expected issues:**
- Loader fails: `success=False`
- `ParsingIssue`: no main tex file found

---

## missing_sections
**Description:** Paper with no abstract and no introduction — only Results and Conclusion.
**Expected issues:**
- Format rule: required section `abstract` missing
- Format rule: required section `introduction` missing

---

## malformed_bib
**Description:** Bibliography with missing fields, duplicate keys, and an uncited entry.
**Expected issues:**
- Reference rule: `missing_author` — author field missing
- Reference rule: `missing_year` — year field missing
- Reference rule: `duplicate_key` — duplicate citation key
- Reference rule: `uncited_book` — entry defined but never cited in text

---

## inline_references
**Description:** References defined via `\bibitem` inside `thebibliography` — no `.bib` file.
**Expected issues:**
- None structurally — all entries have enough data to extract
- Lower confidence scores expected on author/title/year fields vs. BibTeX parsing

---

## raw_inline_references
**Description:** References inside `thebibliography` with no `\bibitem` markers — raw text only.
**Expected issues:**
- Very low confidence scores on all extracted reference fields
- Reference parser may fail to segment entries cleanly
- No citation keys — consistency check will flag all `\cite{}` calls as unresolvable

---

## multiple_main_tex
**Description:** Two `.tex` files both containing `\documentclass` — ambiguous main file.
**Expected issues:**
- Loader warns: multiple main tex candidates found
- Loader picks `main.tex` by name convention if available, otherwise first alphabetically
- `ParsingIssue`: ambiguous main file, falling back to `main.tex`

---

## empty_paper
**Description:** Valid `\documentclass` and `\begin{document}` but nothing inside.
**Expected issues:**
- Format rule: title missing or empty
- Format rule: author missing or empty
- Format rule: all required sections missing
- Parser should not crash — returns `Paper` with empty/low-confidence fields

---

## missing_bibliography
**Description:** Paper with `\cite{}` calls but no `.bib` file and no `thebibliography` environment.
**Expected issues:**
- Reference rule: `smith2020` cited but not defined
- Reference rule: `jones2019` cited but not defined
- Parser returns empty reference list with low confidence

---

## deeply_nested
**Description:** `\input` chain two levels deep: `main.tex` → `chapters/body.tex` → `chapters/sections/details.tex`.
**Expected issues:**
- None structurally — tests recursive file resolution
- Parser must correctly resolve relative paths at each nesting level

---

## non_utf8
**Description:** `.tex` file encoded in latin-1 (not UTF-8) — contains special characters in author names.
**Expected issues:**
- Loader must detect encoding and decode correctly (fallback to latin-1)
- If decoding fails: `ParsingIssue` — encoding error, file read with replacement characters
- Author names with special characters (é, í, ü) must be preserved correctly

# ACM Style Fixture — Parser Report

## What this fixture tests

This fixture (`acm_style/main.tex`) represents a paper using the ACM `acmart` document class.
It exercises three specific parser behaviours that do not appear in simpler fixtures:

1. **Multiple required arguments on a single command** — `\acmConference{ICML}{2024}{Vienna, Austria}`
2. **Multi-line arguments containing nested commands** — `\affiliation{ \institution{...} \department{...} ... }`
3. **Optional class arguments** — `\documentclass[sigconf]{acmart}`

---

## Parsed tree (full output)

```
CMD  \documentclass  opt=['sigconf']  args=['acmart']           type=STRUCTURAL  lines 1-3
CMD  \acmConference  opt=[]  args=['ICML', '2024', 'Vienna, Austria']  type=METADATA  lines 3-4
CMD  \acmYear        opt=[]  args=['2024']                      type=METADATA  lines 4-5
CMD  \acmDOI         opt=[]  args=['10.1145/1234567.1234568']   type=METADATA  lines 5-6
CMD  \copyrightyear  opt=[]  args=['2024']                      type=METADATA  lines 6-8
CMD  \title          opt=[]  args=['ACM Style Paper']           type=METADATA  lines 8-10
CMD  \author         opt=[]  args=['Alice Smith']               type=METADATA  lines 10-11
CMD  \affiliation    opt=[]  args=['\n  \institution{University of Example}\n  \department{Computer Science}\n  \city{Example City}\n  \country{Exampleland}\n']
                                                                type=METADATA  lines 11-17
CMD  \email          opt=[]  args=['alice@example.edu']         type=METADATA  lines 17-19
CMD  \author         opt=[]  args=['Bob Jones']                 type=METADATA  lines 19-20
CMD  \affiliation    opt=[]  args=['\n  \institution{Institute of Technology}\n  \city{Tech City}\n  \country{Techland}\n']
                                                                type=METADATA  lines 20-25
CMD  \email          opt=[]  args=['bob@tech.edu']              type=METADATA  lines 25-27
ENV  [document]                                                               lines 27-41
  CMD  \maketitle      opt=[]  args=[]                          type=METADATA  lines 28-30
  ENV  [abstract]                                                              lines 30-33
    TEXT 'Testing ACM-style commands with multiple required arguments and
venue-specific metadata fields.'                                               lines 30-33
  CMD  \section        opt=[]  args=['Introduction']            type=STRUCTURAL lines 35-36
  TEXT 'This paper uses the acmart document class.'                           lines 36-38
  CMD  \bibliographystyle  opt=[]  args=['ACM-Reference-Format'] type=CITATION lines 38-39
  CMD  \bibliography   opt=[]  args=['references']              type=CITATION  lines 39-41
```

---

## Why it works — step by step

### 1. `\documentclass[sigconf]{acmart}` — optional + required arg

`_extract_args` loops looking for `[` or `{` after the command name.

- Sees `[` → reads until `]` → `optional_args = ['sigconf']`
- Sees `{` → reads until matching `}` → `args = ['acmart']`
- Sees `\n` (next line) → loop breaks

Result: `opt=['sigconf']`, `args=['acmart']`.

---

### 2. `\acmConference{ICML}{2024}{Vienna, Austria}` — three required args

`_extract_args` loops and keeps reading `{...}` blocks as long as they immediately follow each other (only whitespace between them).

- `{ICML}` → `args[0] = 'ICML'`
- `{2024}` → `args[1] = '2024'`
- `{Vienna, Austria}` → `args[2] = 'Vienna, Austria'`

The comma inside the third block is treated as plain text — the parser only cares about `{` and `}` depth, not commas.

---

### 3. `\affiliation{ \institution{...} ... }` — nested commands inside an argument

`_extract_args` tracks brace depth, not content. When it enters `\affiliation{`:

```
depth = 1
\institution{ → depth = 2
University of Example
}            → depth = 1   ← does NOT close the outer arg
\department{ → depth = 2
...
}            → depth = 1
\city{...}   → depth goes 2 → 1
\country{...}→ depth goes 2 → 1
}            → depth = 0   ← NOW the outer arg closes
```

The entire multi-line block — including the inner `\institution`, `\department`, etc. — is stored as a raw string in `args[0]`. The MetadataParser will be responsible for further parsing this block when extracting author affiliations.

---

### 4. Preamble commands vs. document body

All ACM metadata commands (`\acmConference`, `\author`, `\affiliation`, `\email`, etc.) appear **before** `\begin{document}`. The parser makes no distinction — it produces a flat list of `LatexCommand` nodes at the top level, and `\begin{document}` starts a `LatexEnvironment` node that wraps everything after it.

This means MetadataParser will look for `\author` / `\affiliation` / `\email` sequences in the top-level node list, not inside the `document` environment.

---

### 5. Two authors — two separate `\author` + `\affiliation` + `\email` triplets

The parser produces them as six independent top-level commands in source order:

```
\author{Alice Smith}
\affiliation{...}
\email{alice@example.edu}
\author{Bob Jones}
\affiliation{...}
\email{bob@tech.edu}
```

MetadataParser will need to group these by pairing each `\author` with the `\affiliation` and `\email` that immediately follow it.

---

## Known limitation surfaced by this fixture

`\affiliation{...}` stores nested commands as a **raw string**, not as parsed `LatexObject` nodes. For example:

```
args=['\n  \institution{University of Example}\n  \department{Computer Science}\n...']
```

The `\institution`, `\department`, `\city`, `\country` sub-commands are embedded in the string rather than appearing as `LatexCommand` children. This is intentional at the `LatexParser` level — it keeps argument extraction simple and fast. MetadataParser is the right place to run a second parse pass on the affiliation block when it needs those sub-fields.

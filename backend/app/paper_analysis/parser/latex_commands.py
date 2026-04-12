r"""
LaTeX command reference map for academic paper parsing.

Maps command names (without leading backslash) to their CommandType.
Used by parsers to classify LatexLine objects and know what each command means.

Quick reference by category:

STRUCTURAL
----------
documentclass       - declares the document class (article, IEEEtran, acmart, etc.)
                      → always in main tex; used to detect the main file
documentstyle       - legacy LaTeX2.09 equivalent of \documentclass
begin               - opens an environment (document, abstract, figure, table, equation, ...)
end                 - closes an environment
section             - top-level section heading (starred variant = unnumbered)
subsection          - second-level heading
subsubsection       - third-level heading
paragraph           - fourth-level heading
subparagraph        - fifth-level heading
appendix            - marks start of appendix sections
input               - inline-includes another .tex file (no page break, nestable)
include             - inline-includes another .tex file (forces page break, not nestable)
includeonly         - restricts which \include files are actually processed
InputIfFileExists   - conditionally includes a file if it exists
frontmatter         - front matter marker (book class)
mainmatter          - main content marker (book class)
backmatter          - back matter marker (book class)
newtheorem          - defines a theorem-like environment (Theorem, Lemma, Definition, ...)

METADATA
--------
title               - paper title
author              - author block (may contain \and, \AND, \And, \inst, etc.)
date                - submission or publication date (\date{} suppresses it)
maketitle           - renders title/author block
abstract            - some classes use \abstract{} as a command instead of an environment
thanks              - footnote attached to title or author
keywords            - paper keywords (acmart, many other classes)
and                 - separator between authors (standard LaTeX)
AND                 - separator between authors (NeurIPS/ICML style)
And                 - separator between authors (NeurIPS/ICML alternative)

  ACM (acmart class):
acmDOI              - sets the ACM DOI
acmISBN             - sets ISBN for book-like volumes
acmConference       - conference name, date, location
acmJournal          - journal name (mutually exclusive with \acmConference)
acmYear             - conference/publication year
acmPrice            - price metadata
acmSubmissionID     - submission ID (anonymous review)
copyrightyear       - copyright year
orcid               - author ORCID identifier
affiliation         - author affiliation block (acmart), contains sub-commands:
institution         - institution name (inside \affiliation)
department          - department (inside \affiliation)
city                - city (inside \affiliation)
country             - country (inside \affiliation)
postcode            - postal code (inside \affiliation)
email               - author email (acmart standalone command)

  IEEE (IEEEtran class):
IEEEauthorblockN    - author name block
IEEEauthorblockA    - author affiliation block
IEEEauthorrefmark   - shared affiliation reference mark

  authblk package:
affil               - affiliation with optional index (\affil[1]{Dept, Uni})

  General multi-venue:
institute           - author institute (llncs, beamer)

CITATION
--------
  Standard:
cite                - basic citation: \cite{key}

  natbib:
citet               - textual citation: Jones et al. (1990)
citep               - parenthetical citation: (Jones et al., 1990)
citet*              - full author list, textual
citep*              - full author list, parenthetical
citealp             - like \citep but no parentheses: Jones et al., 1990
citealt             - alternative form: Jones et al. 1990
citeauthor          - author names only: Jones et al.
citeyear            - year only: 1990
citenum             - numeric: 11
citetext            - arbitrary text in citation parentheses

  biblatex:
parencite           - author and year in parentheses
parencites          - multiple parenthetical citations
textcite            - author in text, year in parentheses
Textcite            - capitalized variant (sentence start)
autocite            - adapts to citation style (inline or footnote)
footcite            - footnote citation

  Bibliography output:
bibliography        - specifies the .bib file(s): \bibliography{refs}
bibliographystyle   - sets BibTeX style: \bibliographystyle{plain}
addbibresource      - specifies .bib file(s) for biblatex: \addbibresource{refs.bib}
printbibliography   - renders bibliography (biblatex)
bibitem             - inline bibliography entry inside thebibliography environment
newblock            - separator within a \bibitem entry

CROSS_REF
---------
label               - defines a named anchor: \label{sec:intro}
ref                 - references a label by number: \ref{sec:intro}
pageref             - references a label by page: \pageref{sec:intro}
eqref               - equation reference with parentheses (amsmath): \eqref{eq:loss}
autoref             - smart reference with type prefix (hyperref): \autoref{sec:intro}
nameref             - references by name (hyperref): \nameref{sec:intro}
vref                - context-aware reference (varioref)
cref                - intelligent reference with type name (cleveref): \cref{eq1}
Cref                - capitalized variant (sentence start): \Cref{eq1}
crefrange           - range reference (cleveref): \crefrange{eq1}{eq5}
Crefrange           - capitalized range variant

PACKAGE
-------
usepackage          - imports a package: \usepackage[options]{name}
RequirePackage      - same as usepackage but used inside class/style files
RequirePackageWithOptions - loads package with previously passed options
PassOptionsToPackage - passes options to a package before it loads
PassOptionsToClass  - passes options to a class before it loads
LoadClass           - loads a base class inside a custom class file

HYPERLINK
---------
href                - clickable text linking to URL: \href{url}{text}
url                 - displays a clickable URL: \url{https://...}
mailto              - email link: \mailto{user@example.com}
"""

from backend.app.paper_analysis.models.enums import CommandType, SectionType

COMMAND_TYPE_MAP: dict[str, CommandType] = {

    # ------------------------------------------------------------------ STRUCTURAL
    "documentclass":            CommandType.STRUCTURAL,
    "documentstyle":            CommandType.STRUCTURAL,
    "begin":                    CommandType.STRUCTURAL,
    "end":                      CommandType.STRUCTURAL,
    "section":                  CommandType.STRUCTURAL,
    "section*":                 CommandType.STRUCTURAL,
    "subsection":               CommandType.STRUCTURAL,
    "subsection*":              CommandType.STRUCTURAL,
    "subsubsection":            CommandType.STRUCTURAL,
    "subsubsection*":           CommandType.STRUCTURAL,
    "paragraph":                CommandType.STRUCTURAL,
    "paragraph*":               CommandType.STRUCTURAL,
    "subparagraph":             CommandType.STRUCTURAL,
    "subparagraph*":            CommandType.STRUCTURAL,
    "appendix":                 CommandType.STRUCTURAL,
    "input":                    CommandType.STRUCTURAL,
    "include":                  CommandType.STRUCTURAL,
    "includeonly":              CommandType.STRUCTURAL,
    "InputIfFileExists":        CommandType.STRUCTURAL,
    "frontmatter":              CommandType.STRUCTURAL,
    "mainmatter":               CommandType.STRUCTURAL,
    "backmatter":               CommandType.STRUCTURAL,
    "newtheorem":               CommandType.STRUCTURAL,
    "newtheorem*":              CommandType.STRUCTURAL,

    # ------------------------------------------------------------------ METADATA
    "title":                    CommandType.METADATA,
    "author":                   CommandType.METADATA,
    "date":                     CommandType.METADATA,
    "maketitle":                CommandType.METADATA,
    "abstract":                 CommandType.METADATA,
    "thanks":                   CommandType.METADATA,
    "keywords":                 CommandType.METADATA,
    "and":                      CommandType.METADATA,
    "AND":                      CommandType.METADATA,
    "And":                      CommandType.METADATA,

    # ACM (acmart)
    "acmDOI":                   CommandType.METADATA,
    "acmISBN":                  CommandType.METADATA,
    "acmConference":            CommandType.METADATA,
    "acmJournal":               CommandType.METADATA,
    "acmYear":                  CommandType.METADATA,
    "acmPrice":                 CommandType.METADATA,
    "acmSubmissionID":          CommandType.METADATA,
    "copyrightyear":            CommandType.METADATA,
    "orcid":                    CommandType.METADATA,
    "affiliation":              CommandType.METADATA,
    "institution":              CommandType.METADATA,
    "department":               CommandType.METADATA,
    "city":                     CommandType.METADATA,
    "country":                  CommandType.METADATA,
    "postcode":                 CommandType.METADATA,
    "email":                    CommandType.METADATA,

    # IEEE (IEEEtran)
    "IEEEauthorblockN":         CommandType.METADATA,
    "IEEEauthorblockA":         CommandType.METADATA,
    "IEEEauthorrefmark":        CommandType.METADATA,

    # authblk package
    "affil":                    CommandType.METADATA,

    # General
    "institute":                CommandType.METADATA,

    # ------------------------------------------------------------------ CITATION
    # Standard
    "cite":                     CommandType.CITATION,

    # natbib
    "citet":                    CommandType.CITATION,
    "citep":                    CommandType.CITATION,
    "citet*":                   CommandType.CITATION,
    "citep*":                   CommandType.CITATION,
    "citealp":                  CommandType.CITATION,
    "citealt":                  CommandType.CITATION,
    "citeauthor":               CommandType.CITATION,
    "citeyear":                 CommandType.CITATION,
    "citenum":                  CommandType.CITATION,
    "citetext":                 CommandType.CITATION,

    # biblatex
    "parencite":                CommandType.CITATION,
    "parencites":               CommandType.CITATION,
    "textcite":                 CommandType.CITATION,
    "Textcite":                 CommandType.CITATION,
    "autocite":                 CommandType.CITATION,
    "footcite":                 CommandType.CITATION,

    # Bibliography output
    "bibliography":             CommandType.CITATION,
    "bibliographystyle":        CommandType.CITATION,
    "addbibresource":           CommandType.CITATION,
    "printbibliography":        CommandType.CITATION,
    "bibitem":                  CommandType.CITATION,
    "newblock":                 CommandType.CITATION,

    # ------------------------------------------------------------------ CROSS_REF
    "label":                    CommandType.CROSS_REF,
    "ref":                      CommandType.CROSS_REF,
    "pageref":                  CommandType.CROSS_REF,
    "eqref":                    CommandType.CROSS_REF,
    "autoref":                  CommandType.CROSS_REF,
    "nameref":                  CommandType.CROSS_REF,
    "vref":                     CommandType.CROSS_REF,
    "cref":                     CommandType.CROSS_REF,
    "Cref":                     CommandType.CROSS_REF,
    "crefrange":                CommandType.CROSS_REF,
    "Crefrange":                CommandType.CROSS_REF,

    # ------------------------------------------------------------------ PACKAGE
    "usepackage":               CommandType.PACKAGE,
    "RequirePackage":           CommandType.PACKAGE,
    "RequirePackageWithOptions": CommandType.PACKAGE,
    "PassOptionsToPackage":     CommandType.PACKAGE,
    "PassOptionsToClass":       CommandType.PACKAGE,
    "LoadClass":                CommandType.PACKAGE,

    # ------------------------------------------------------------------ HYPERLINK (OTHER)
    # These appear in papers but don't fit the above categories cleanly;
    # classify as OTHER so parsers can handle them explicitly if needed.
    "href":                     CommandType.OTHER,
    "url":                      CommandType.OTHER,
    "mailto":                   CommandType.OTHER,
}

# ---------------------------------------------------------------------- SECTION LEVELS
# Maps command name (with or without *) to heading level.
# Used by SectionParser to determine Section.level.
SECTION_COMMAND_LEVELS: dict[str, int] = {
    "section":          1,
    "section*":         1,
    "subsection":       2,
    "subsection*":      2,
    "subsubsection":    3,
    "subsubsection*":   3,
}

# ---------------------------------------------------------------------- SECTION TYPES
# Maps lowercase title keywords to SectionType.
# Used by SectionParser to infer Section.type from the section heading.
SECTION_TYPE_KEYWORDS: dict[str, SectionType] = {
    "abstract":     SectionType.ABSTRACT,
    "introduction": SectionType.INTRODUCTION,
    "references":   SectionType.REFERENCES,
    "bibliography": SectionType.REFERENCES,
}

# Commands typed as CITATION that are bibliography management, not in-text cite commands.
# CitationParser uses this to skip them when building the Citation list.
NON_CITE_CITATION_COMMANDS: frozenset[str] = frozenset({
    "bibliography",
    "bibliographystyle",
    "addbibresource",
    "printbibliography",
    "bibitem",
    "newblock",
})

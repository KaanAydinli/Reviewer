# ------------------------------------------------------------------ FormatParser lookup tables

FONT_SIZE_OPTIONS: dict[str, int] = {
    "10pt": 10,
    "11pt": 11,
    "12pt": 12,
}

COLUMN_OPTIONS: dict[str, int] = {
    "twocolumn": 2,
    "onecolumn": 1,
}

PAPER_SIZE_OPTIONS: frozenset[str] = frozenset({
    "a4paper", "a5paper", "b5paper",
    "letterpaper", "legalpaper", "executivepaper",
})

# \setlength arguments that indicate margin/geometry tampering
MARGIN_LENGTHS: frozenset[str] = frozenset({
    "textwidth", "textheight",
    "oddsidemargin", "evensidemargin",
    "topmargin", "marginparwidth", "marginparsep",
    "headheight", "headsep", "footskip",
    "hoffset", "voffset",
})

# Commands whose mere presence signals a global line-spacing override
LINE_SPACING_COMMANDS: frozenset[str] = frozenset({
    "linespread",       # standard LaTeX: \linespread{1.3}
    "doublespacing",    # setspace package
    "onehalfspacing",   # setspace package
    "setstretch",       # setspace package: \setstretch{1.5}
})

# ------------------------------------------------------------------ CrossRef enricher
ENRICHED_CONFIDENCE = 0.85
ENRICHER_TIMEOUT_SECONDS = 8

SEMANTIC_SCHOLAR_API = "https://api.semanticscholar.org/graph/v1/paper/DOI:{doi}"
SEMANTIC_SCHOLAR_FIELDS = "title,year,authors,venue,externalIds"

CROSSREF_API = "https://api.crossref.org/works/{doi}"

ENRICHED_SOURCE_TAG = "enriched:{source}"

# ------------------------------------------------------------------ project loader
SKIP_DIRS = {".git", ".venv", "__pycache__", "node_modules", ".idea", ".vscode"}

SKIP_EXTENSIONS = {
    ".aux", ".log", ".pdf", ".png", ".jpg", ".jpeg", ".eps", ".gif",
    ".fdb_latexmk", ".fls", ".toc", ".bbl", ".blg", ".out", ".synctex.gz",
    ".lof", ".lot", ".idx", ".ilg", ".ind", ".dvi",
}

RELEVANT_EXTENSIONS = {".tex", ".bib", ".sty", ".cls"}

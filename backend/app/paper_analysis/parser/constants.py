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

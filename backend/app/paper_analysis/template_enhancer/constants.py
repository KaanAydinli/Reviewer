from __future__ import annotations

# Timeout for git clone operations on template repos
TEMPLATE_CLONE_TIMEOUT_SECONDS = 60

# File extensions to collect from a template project for LLM context
# .md included here (unlike user papers) because READMEs carry venue constraints
TEMPLATE_RELEVANT_EXTENSIONS = frozenset({".tex", ".sty", ".cls", ".md"})

# Maximum characters to feed from a single .sty / .cls file to the LLM
# (style files can be enormous — cap to avoid context overflow)
STYLE_FILE_CHAR_LIMIT = 8_000

from __future__ import annotations

# Maximum number of LLM rewrite attempts before giving up
MAX_RETRIES = 1

# Sections with word-overlap below this threshold are flagged in review_tex
SIMILARITY_THRESHOLD = 0.6

# Claude model used for conversion
LLM_MODEL = "claude-sonnet-4-6"

# Claude Sonnet 4.6 context window (input + output combined)
MODEL_CONTEXT_WINDOW = 200_000

# Hard output token cap for Claude Sonnet 4.6 without extended output beta
MODEL_MAX_OUTPUT_TOKENS = 8_192

# Hard output token cap when extended output beta is enabled
MODEL_MAX_OUTPUT_TOKENS_EXTENDED = 64_000

# Safety margin subtracted from available output tokens to avoid hitting the cap
OUTPUT_TOKEN_SAFETY_MARGIN = 512

# If expected output tokens exceed this, switch to chunked mode.
# Now that the extended output beta is enabled (64K cap), only chunk papers
# that genuinely won't fit in a single response.
CHUNKED_MODE_TOKEN_THRESHOLD = MODEL_MAX_OUTPUT_TOKENS_EXTENDED

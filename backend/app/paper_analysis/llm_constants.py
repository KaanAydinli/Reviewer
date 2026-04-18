from __future__ import annotations

# ------------------------------------------------------------------
# Claude (Anthropic)
# ------------------------------------------------------------------

CLAUDE_DEFAULT_MODEL = "claude-sonnet-4-6"
CLAUDE_CONTEXT_WINDOW = 200_000
CLAUDE_MAX_OUTPUT_TOKENS = 8_192

# ------------------------------------------------------------------
# DeepSeek
# ------------------------------------------------------------------

DEEPSEEK_DEFAULT_MODEL = "deepseek-chat"
DEEPSEEK_BASE_URL = "https://api.deepseek.com"
DEEPSEEK_CONTEXT_WINDOW = 64_000
DEEPSEEK_MAX_OUTPUT_TOKENS = 8_192
DEEPSEEK_CHARS_PER_TOKEN = 4  # estimated — no native token count endpoint

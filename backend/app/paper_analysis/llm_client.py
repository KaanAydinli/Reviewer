from __future__ import annotations

import os
from abc import ABC, abstractmethod

from .llm_constants import (
    CLAUDE_CONTEXT_WINDOW,
    CLAUDE_DEFAULT_MODEL,
    CLAUDE_MAX_OUTPUT_TOKENS,
    DEEPSEEK_BASE_URL,
    DEEPSEEK_CHARS_PER_TOKEN,
    DEEPSEEK_CONTEXT_WINDOW,
    DEEPSEEK_DEFAULT_MODEL,
    DEEPSEEK_MAX_OUTPUT_TOKENS,
)


class LLMClient(ABC):
    """
    Abstract base for LLM provider clients.

    Implementors must provide:
      - complete()       — send a prompt, get a text response
      - count_tokens()   — exact token count for a string
      - context_window   — total input + output token budget
      - max_output_tokens — hard cap on response length for this model
    """

    @abstractmethod
    def complete(self, prompt: str, max_tokens: int, system: str = "") -> str:
        """
        Sends prompt to the model and returns the generated text.
        system is an optional system-level instruction (supported natively
        by Claude; prepended to the prompt for providers that lack it).

        Raises RuntimeError on API failure or empty response.
        """
        raise NotImplementedError

    @abstractmethod
    def count_tokens(self, text: str) -> int:
        """
        Returns the exact token count of text for this model.
        Used to compute dynamic max_tokens before each API call.
        """
        raise NotImplementedError

    @property
    @abstractmethod
    def context_window(self) -> int:
        """Total input + output token budget for this model."""
        raise NotImplementedError

    @property
    @abstractmethod
    def max_output_tokens(self) -> int:
        """Hard cap on the number of tokens the model may generate per call."""
        raise NotImplementedError


class ClaudeClient(LLMClient):
    """
    LLMClient implementation for Claude models via the Anthropic SDK.

    Reads ANTHROPIC_API_KEY from the environment.
    Defaults to claude-sonnet-4-6 but any Claude model ID can be passed.

    Token counting uses the SDK's native count_tokens endpoint so the
    count is exact for the specified model, not an estimate.
    """

    _CONTEXT_WINDOW = CLAUDE_CONTEXT_WINDOW
    _MAX_OUTPUT_TOKENS = CLAUDE_MAX_OUTPUT_TOKENS

    def __init__(self, model: str = CLAUDE_DEFAULT_MODEL) -> None:
        import anthropic
        api_key = os.environ.get("ANTHROPIC_API_KEY")
        if not api_key:
            raise RuntimeError("ANTHROPIC_API_KEY environment variable is not set.")
        self._client = anthropic.Anthropic(api_key=api_key)
        self._model = model

    def complete(self, prompt: str, max_tokens: int, system: str = "") -> str:
        text = ""
        with self._client.beta.messages.stream(
            model=self._model,
            max_tokens=max_tokens,
            system=system,
            messages=[{"role": "user", "content": prompt}],
            betas=["output-128k-2025-02-19"],
        ) as stream:
            for chunk in stream.text_stream:
                text += chunk
        if not text:
            raise RuntimeError(f"Claude returned an empty response for model {self._model}.")
        return text

    def count_tokens(self, text: str) -> int:
        response = self._client.messages.count_tokens(
            model=self._model,
            messages=[{"role": "user", "content": text}],
        )
        return response.input_tokens

    @property
    def context_window(self) -> int:
        return self._CONTEXT_WINDOW

    @property
    def max_output_tokens(self) -> int:
        return self._MAX_OUTPUT_TOKENS


class DeepSeekClient(LLMClient):
    """
    LLMClient stub for DeepSeek V3 via the OpenAI-compatible API.

    Reads DEEPSEEK_API_KEY from the environment.
    Token counting is estimated (DeepSeek has no native count endpoint).

    NOT YET IMPLEMENTED — complete() raises NotImplementedError.
    """

    _BASE_URL = DEEPSEEK_BASE_URL
    _CONTEXT_WINDOW = DEEPSEEK_CONTEXT_WINDOW
    _MAX_OUTPUT_TOKENS = DEEPSEEK_MAX_OUTPUT_TOKENS
    _CHARS_PER_TOKEN = DEEPSEEK_CHARS_PER_TOKEN

    def __init__(self, model: str = DEEPSEEK_DEFAULT_MODEL) -> None:
        api_key = os.environ.get("DEEPSEEK_API_KEY")
        if not api_key:
            raise RuntimeError("DEEPSEEK_API_KEY environment variable is not set.")
        self._model = model
        self._api_key = api_key

    def complete(self, prompt: str, max_tokens: int, system: str = "") -> str:
        raise NotImplementedError("DeepSeekClient is not yet implemented.")

    def count_tokens(self, text: str) -> int:
        return max(1, len(text) // self._CHARS_PER_TOKEN)

    @property
    def context_window(self) -> int:
        return self._CONTEXT_WINDOW

    @property
    def max_output_tokens(self) -> int:
        return self._MAX_OUTPUT_TOKENS


def make_llm_client() -> LLMClient:
    """
    Factory that reads LLM_PROVIDER from the environment and returns the
    appropriate client. Defaults to ClaudeClient when LLM_PROVIDER is unset.

    Supported values:
      LLM_PROVIDER=claude    → ClaudeClient (default)
      LLM_PROVIDER=deepseek  → DeepSeekClient
    """
    provider = os.environ.get("LLM_PROVIDER", "claude").lower()
    if provider == "deepseek":
        return DeepSeekClient()
    return ClaudeClient()

"""Claude Haiku 4.5 batched yes/no answerer for the quality checklist.

The AI is asked to read a numbered list of empirical-standard checklist
items and return ONLY the indices of items that the paper appears to
satisfy. We then turn those into ``answer=true`` and leave the rest as
``answer=false``. Doing it in one round-trip keeps the call cost flat
(one request per paper, regardless of how many standards were selected).
"""
from __future__ import annotations

import json
import logging
import os
import re
from typing import Any

log = logging.getLogger(__name__)

HAIKU_MODEL = os.environ.get(
    "ANTHROPIC_HAIKU_MODEL", "claude-haiku-4-5"
)
MAX_OUTPUT_TOKENS = 2048


def _client():
    import anthropic

    api_key = os.environ.get("ANTHROPIC_API_KEY")
    if not api_key:
        raise RuntimeError("ANTHROPIC_API_KEY environment variable is not set.")
    return anthropic.Anthropic(api_key=api_key)


def _build_prompt(paper_context: str, questions: list[dict[str, Any]]) -> str:
    lines = [
        "You are auditing a software-engineering research paper against a",
        "checklist derived from the ACM SIGSOFT Empirical Standards.",
        "",
        "PAPER CONTEXT:",
        paper_context.strip() or "(no additional context available)",
        "",
        "CHECKLIST ITEMS — each is a positive claim the paper should satisfy.",
        "Reply ONLY with a JSON object of the form:",
        '  {"yes": [<indices>]}',
        "where <indices> is the 0-based indices of items the paper PLAUSIBLY satisfies.",
        "Be conservative: if you cannot confirm an item from the context, leave it out.",
        "Do not include any prose, explanations, or markdown — only the JSON object.",
        "",
        "ITEMS:",
    ]
    for idx, q in enumerate(questions):
        category = q.get("category", "")
        prompt = q.get("prompt", "")
        lines.append(f"{idx}. [{category}] {prompt}")
    return "\n".join(lines)


def _parse_indices(text: str, max_index: int) -> set[int]:
    """Robustly pluck the ``yes`` index list from the model's reply."""
    if not text:
        return set()

    # Try to find the first JSON object in the reply.
    obj: Any = None
    match = re.search(r"\{[^{}]*\"yes\"\s*:\s*\[[^\]]*\][^{}]*\}", text, re.DOTALL)
    if match:
        try:
            obj = json.loads(match.group(0))
        except json.JSONDecodeError:
            obj = None
    if obj is None:
        try:
            obj = json.loads(text)
        except json.JSONDecodeError:
            obj = None

    indices: list[int] = []
    if isinstance(obj, dict):
        raw = obj.get("yes") or obj.get("indices") or []
        if isinstance(raw, list):
            for item in raw:
                try:
                    indices.append(int(item))
                except (TypeError, ValueError):
                    continue
    else:
        # Last resort: pick any integer from the reply.
        indices = [int(x) for x in re.findall(r"\b\d+\b", text)]

    return {i for i in indices if 0 <= i < max_index}


def answer_yes_indices(
    paper_context: str, questions: list[dict[str, Any]]
) -> set[int]:
    """Return the indices of questions the AI considers satisfied.

    On any failure, returns an empty set — callers should default unanswered
    questions to ``False`` and surface the error via the checklist row.
    """
    if not questions:
        return set()

    prompt = _build_prompt(paper_context, questions)
    client = _client()

    response = client.messages.create(
        model=HAIKU_MODEL,
        max_tokens=MAX_OUTPUT_TOKENS,
        system=(
            "You audit research papers against empirical-standard checklists. "
            "Reply with ONLY the requested JSON object."
        ),
        messages=[{"role": "user", "content": prompt}],
    )

    if not response.content:
        return set()
    text = response.content[0].text or ""
    log.debug("haiku checklist reply: %s", text[:200])
    return _parse_indices(text, len(questions))

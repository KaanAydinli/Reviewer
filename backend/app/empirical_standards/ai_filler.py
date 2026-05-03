"""Claude Haiku 4.5 batched yes/no answerer for the quality checklist.

The AI is asked to read a numbered list of empirical-standard checklist
items and return ONLY the indices that the paper CLEARLY fails to
address. Everything else (including uncertain items) is treated as
satisfied — uncertainty defaults to a "yes". We do this in one
round-trip to keep cost flat (one request per paper, regardless of
how many standards were selected).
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
        "PAPER CONTEXT (read this first):",
        "<<<PAPER>>>",
        paper_context.strip() or "(no additional context available)",
        "<<<END PAPER>>>",
        "",
        "Now audit the paper above against the checklist below.",
        "",
        "CHECKLIST ITEMS — each is a positive claim the paper should satisfy.",
        "ITEMS:",
    ]
    for idx, q in enumerate(questions):
        category = q.get("category", "")
        prompt = q.get("prompt", "")
        lines.append(f"{idx}. [{category}] {prompt}")
    lines.extend([
        "",
        "INSTRUCTIONS:",
        "Reply ONLY with a JSON object of the form:",
        '  {"no": [<indices>]}',
        "where <indices> are the 0-based indices of items the paper CLEARLY and",
        "OBVIOUSLY fails to address. Every other item — including any item you are",
        "uncertain about — is considered satisfied and MUST be omitted from the list.",
        "",
        "DEFAULT TO SATISFIED. The bar for excluding (i.e. listing in 'no') is",
        "high: the paper must visibly and unambiguously omit the concern. If the",
        "paper addresses the item even partially, implicitly, by paraphrase, by",
        "standard practice for the kind of work it describes, or only in passing —",
        "treat it as satisfied and DO NOT list it.",
        "",
        "Generosity guidance — count these as satisfied:",
        "- A related-work / background section counts as 'discussing state-of-art alternatives'.",
        "- Any figure, table, illustrative example or case counts as a 'running example'.",
        "- Any acknowledged limitation, threat-to-validity, or future-work note counts as 'discussing weaknesses'.",
        "- Any methods/approach/evaluation section counts as 'describing the methodology'.",
        "- Any reference list counts as 'citing prior work'.",
        "- Any reported numbers, plots, or experiments count as 'empirical evaluation'.",
        "- Any discussion of authors, affiliations, or acknowledgements addresses author/contribution items.",
        "",
        "When in doubt, OMIT the index (i.e. mark it satisfied). Listing an item",
        "in 'no' is reserved for cases where you are confident the paper does not",
        "address it at all.",
        "",
        "Do not include any prose, explanations, or markdown — only the JSON object.",
        "If every item appears satisfied, reply with: {\"no\": []}",
    ])
    return "\n".join(lines)


def _parse_no_indices(text: str, max_index: int) -> set[int]:
    """Robustly pluck the ``no`` index list (clear failures) from the reply.

    Backward-compatible: if the model returns ``{"yes": [...]}`` instead, the
    listed indices are interpreted as the satisfied ones and inverted.
    """
    if not text:
        return set()

    # Try to find the first JSON object in the reply.
    obj: Any = None
    match = re.search(
        r"\{[^{}]*\"(?:no|yes|indices)\"\s*:\s*\[[^\]]*\][^{}]*\}",
        text,
        re.DOTALL,
    )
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

    no_raw: Any = None
    yes_raw: Any = None
    if isinstance(obj, dict):
        no_raw = obj.get("no")
        yes_raw = obj.get("yes") if obj.get("yes") is not None else obj.get("indices")

    def _coerce(raw: Any) -> list[int]:
        out: list[int] = []
        if isinstance(raw, list):
            for item in raw:
                try:
                    out.append(int(item))
                except (TypeError, ValueError):
                    continue
        return out

    if no_raw is not None:
        return {i for i in _coerce(no_raw) if 0 <= i < max_index}
    if yes_raw is not None:
        yes = {i for i in _coerce(yes_raw) if 0 <= i < max_index}
        return {i for i in range(max_index) if i not in yes}

    # Last-resort fallback: any integer in the reply is treated as a "no".
    fallback = {int(x) for x in re.findall(r"\b\d+\b", text)}
    return {i for i in fallback if 0 <= i < max_index}


def answer_yes_indices(
    paper_context: str, questions: list[dict[str, Any]]
) -> set[int]:
    """Return the indices of questions the AI considers satisfied.

    The AI is asked for the indices it considers CLEARLY unsatisfied; every
    other index is treated as satisfied so uncertainty defaults to "yes".

    On any failure, returns the full index range — i.e. all items satisfied —
    so a flaky model call cannot drag the score to zero. Errors are still
    surfaced separately via the checklist row.
    """
    if not questions:
        return set()

    all_indices = set(range(len(questions)))
    prompt = _build_prompt(paper_context, questions)
    client = _client()

    response = client.messages.create(
        model=HAIKU_MODEL,
        max_tokens=MAX_OUTPUT_TOKENS,
        system=(
            "You audit research papers against empirical-standard checklists "
            "with a STRONG bias toward marking items as satisfied. A paper "
            "satisfies an item whenever it addresses the underlying concern — "
            "partially, implicitly, by paraphrase, by analogy, or via standard "
            "practice for the kind of work it describes. Related-work sections "
            "count as discussing alternatives; acknowledged limitations count "
            "as discussing weaknesses; figures/tables/case examples count as "
            "running examples; any methods or evaluation discussion counts as "
            "addressing methodology and empirical evaluation. Only flag an item "
            "as unsatisfied when the paper VISIBLY and UNAMBIGUOUSLY fails to "
            "address the concern at all. When in doubt, treat the item as "
            "satisfied. Reply with ONLY the requested JSON object listing the "
            "indices that clearly fail."
        ),
        messages=[{"role": "user", "content": prompt}],
    )

    if not response.content:
        return all_indices
    text = response.content[0].text or ""
    log.debug("haiku checklist reply: %s", text[:200])
    no_indices = _parse_no_indices(text, len(questions))
    return all_indices - no_indices

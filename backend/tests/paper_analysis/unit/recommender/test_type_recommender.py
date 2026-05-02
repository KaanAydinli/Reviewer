from __future__ import annotations

import json
from unittest.mock import MagicMock

import pytest

from backend.app.paper_analysis.recommender.type_recommender import TypeRecommender, VenueContext


_SNIPPET = "We propose a new benchmark for evaluating large language models on reasoning tasks."


def _client(response: str) -> MagicMock:
    mock = MagicMock()
    mock.complete.return_value = response
    return mock


# ---------------------------------------------------------------------------
# Happy path
# ---------------------------------------------------------------------------

def test_recommend_returns_correct_type() -> None:
    payload = json.dumps({"paper_type": "ACADEMIC_RESEARCH", "reason": "Proposes a novel benchmark."})
    rec = TypeRecommender(client=_client(payload)).recommend(_SNIPPET)
    assert rec is not None
    assert rec.paper_type == "ACADEMIC_RESEARCH"
    assert len(rec.reason) > 5


def test_recommend_with_venue_context() -> None:
    payload = json.dumps({"paper_type": "CONFERENCE", "reason": "Short 8-page conference paper."})
    venue = VenueContext(name="NeurIPS", description="A top ML conference.")
    mock = MagicMock()
    mock.complete.return_value = payload
    rec = TypeRecommender(client=mock).recommend(_SNIPPET, venue=venue)
    assert rec is not None
    assert rec.paper_type == "CONFERENCE"
    # Venue context must have been injected into the prompt
    prompt_arg = mock.complete.call_args[0][0]
    assert "NeurIPS" in prompt_arg


def test_recommend_case_insensitive_type() -> None:
    payload = json.dumps({"paper_type": "survey", "reason": "Reviews existing literature on the topic."})
    rec = TypeRecommender(client=_client(payload)).recommend(_SNIPPET)
    assert rec is not None
    assert rec.paper_type == "SURVEY"


def test_recommend_strips_markdown_fences() -> None:
    payload = "```json\n" + json.dumps({"paper_type": "THESIS", "reason": "A full doctoral thesis."}) + "\n```"
    rec = TypeRecommender(client=_client(payload)).recommend(_SNIPPET)
    assert rec is not None
    assert rec.paper_type == "THESIS"


# ---------------------------------------------------------------------------
# Retry / failure
# ---------------------------------------------------------------------------

def test_recommend_retries_on_bad_json() -> None:
    good = json.dumps({"paper_type": "WORKSHOP", "reason": "Early-stage position paper."})
    mock = MagicMock()
    mock.complete.side_effect = ["garbage", good]
    rec = TypeRecommender(client=mock).recommend(_SNIPPET)
    assert rec is not None
    assert rec.paper_type == "WORKSHOP"
    assert mock.complete.call_count == 2


def test_recommend_returns_none_after_all_attempts_fail() -> None:
    mock = MagicMock()
    mock.complete.return_value = "not json at all"
    rec = TypeRecommender(client=mock).recommend(_SNIPPET)
    assert rec is None

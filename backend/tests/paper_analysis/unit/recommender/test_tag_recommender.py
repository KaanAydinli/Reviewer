from __future__ import annotations

import json
from unittest.mock import MagicMock

import pytest

from backend.app.paper_analysis.recommender.tag_recommender import TagOption, TagRecommender


_OPTIONS = [
    TagOption(id=1, slug="machine-learning", name="Machine Learning", description="ML papers"),
    TagOption(id=2, slug="nlp", name="NLP", description="Natural language processing"),
    TagOption(id=3, slug="cv", name="Computer Vision", description="Image and video understanding"),
]

_SNIPPET = "We propose a transformer architecture for image classification tasks."


def _client(response: str) -> MagicMock:
    mock = MagicMock()
    mock.complete.return_value = response
    return mock


# ---------------------------------------------------------------------------
# Happy path
# ---------------------------------------------------------------------------

def test_recommend_returns_correct_tag() -> None:
    payload = json.dumps({"tag_slug": "cv", "reason": "The paper is about image classification."})
    rec = TagRecommender(client=_client(payload)).recommend(_SNIPPET, _OPTIONS)
    assert rec is not None
    assert rec.tag_slug == "cv"
    assert rec.tag_id == 3
    assert rec.tag_name == "Computer Vision"
    assert len(rec.reason) > 5


def test_recommend_strips_markdown_fences() -> None:
    payload = "```json\n" + json.dumps({"tag_slug": "nlp", "reason": "It processes natural language."}) + "\n```"
    rec = TagRecommender(client=_client(payload)).recommend(_SNIPPET, _OPTIONS)
    assert rec is not None
    assert rec.tag_slug == "nlp"


# ---------------------------------------------------------------------------
# Retry behaviour
# ---------------------------------------------------------------------------

def test_recommend_retries_on_bad_json() -> None:
    good = json.dumps({"tag_slug": "machine-learning", "reason": "Uses a novel ML approach."})
    mock = MagicMock()
    mock.complete.side_effect = ["not valid json", good]
    rec = TagRecommender(client=mock).recommend(_SNIPPET, _OPTIONS)
    assert rec is not None
    assert rec.tag_slug == "machine-learning"
    assert mock.complete.call_count == 2


def test_recommend_returns_none_after_all_attempts_fail() -> None:
    mock = MagicMock()
    mock.complete.return_value = "totally wrong"
    rec = TagRecommender(client=mock).recommend(_SNIPPET, _OPTIONS)
    assert rec is None


# ---------------------------------------------------------------------------
# Edge cases
# ---------------------------------------------------------------------------

def test_recommend_returns_none_for_empty_options() -> None:
    rec = TagRecommender(client=_client("{}")).recommend(_SNIPPET, [])
    assert rec is None


def test_recommend_unknown_slug_triggers_retry() -> None:
    bad = json.dumps({"tag_slug": "nonexistent", "reason": "Some reason here."})
    good = json.dumps({"tag_slug": "cv", "reason": "It is about image classification."})
    mock = MagicMock()
    mock.complete.side_effect = [bad, good]
    rec = TagRecommender(client=mock).recommend(_SNIPPET, _OPTIONS)
    assert rec is not None
    assert rec.tag_slug == "cv"

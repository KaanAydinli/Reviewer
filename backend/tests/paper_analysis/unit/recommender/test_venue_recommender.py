from __future__ import annotations

import json
from unittest.mock import MagicMock

import pytest

from backend.app.paper_analysis.recommender.venue_recommender import VenueOption, VenueRecommender


_OPTIONS = [
    VenueOption(id=1, name="NeurIPS", description="Top ML conference.", has_template=True),
    VenueOption(id=2, name="ICML", description="International ML conference.", has_template=True),
    VenueOption(id=3, name="ACL", description="Computational linguistics conference.", has_template=False),
]

_SNIPPET = "We propose a new attention mechanism that outperforms transformers on NLP benchmarks."


def _client(response: str) -> MagicMock:
    mock = MagicMock()
    mock.complete.return_value = response
    return mock


def _recs(*items) -> str:
    return json.dumps({"recommendations": list(items)})


# ---------------------------------------------------------------------------
# Happy path — DB venues
# ---------------------------------------------------------------------------

def test_recommend_returns_db_venues() -> None:
    payload = _recs(
        {"venue_id": 3, "name": "ACL", "reason": "Strong NLP focus."},
        {"venue_id": 1, "name": "NeurIPS", "reason": "Attention mechanisms are core ML."},
        {"venue_id": 2, "name": "ICML", "reason": "Broad ML coverage."},
    )
    results = VenueRecommender(client=_client(payload)).recommend(_SNIPPET, _OPTIONS)
    assert len(results) == 3
    assert results[0].venue_id == 3
    assert results[0].name == "ACL"
    assert results[1].venue_id == 1


# ---------------------------------------------------------------------------
# External venues (venue_id: null)
# ---------------------------------------------------------------------------

def test_recommend_handles_external_venue() -> None:
    payload = _recs(
        {"venue_id": 3, "name": "ACL", "reason": "NLP focus."},
        {"venue_id": None, "name": "EMNLP", "reason": "Another NLP venue."},
        {"venue_id": None, "name": "NAACL", "reason": "North American NLP."},
    )
    results = VenueRecommender(client=_client(payload)).recommend(_SNIPPET, _OPTIONS)
    assert len(results) == 3
    external = [r for r in results if r.venue_id is None]
    assert len(external) == 2
    names = {r.name for r in external}
    assert "EMNLP" in names
    assert "NAACL" in names
    for r in external:
        assert r.has_template is False


# ---------------------------------------------------------------------------
# Current venue exclusion
# ---------------------------------------------------------------------------

def test_current_venue_block_appears_in_prompt() -> None:
    mock = MagicMock()
    mock.complete.return_value = _recs(
        {"venue_id": 1, "name": "NeurIPS", "reason": "Good ML fit."},
        {"venue_id": 2, "name": "ICML", "reason": "Strong ML conference."},
        {"venue_id": None, "name": "ICLR", "reason": "Representation learning."},
    )
    VenueRecommender(client=mock).recommend(
        _SNIPPET, _OPTIONS,
        current_venue_name="ACL",
        current_venue_description="Computational linguistics.",
    )
    prompt = mock.complete.call_args[0][0]
    assert "ACL" in prompt
    assert "Do NOT include this venue" in prompt


# ---------------------------------------------------------------------------
# Unknown venue_id skipped
# ---------------------------------------------------------------------------

def test_unknown_venue_id_is_skipped() -> None:
    payload = _recs(
        {"venue_id": 999, "name": "Ghost", "reason": "Not in DB."},
        {"venue_id": 1, "name": "NeurIPS", "reason": "Good fit."},
        {"venue_id": 2, "name": "ICML", "reason": "Broad ML."},
    )
    results = VenueRecommender(client=_client(payload)).recommend(_SNIPPET, _OPTIONS)
    ids = [r.venue_id for r in results]
    assert 999 not in ids
    assert 1 in ids


# ---------------------------------------------------------------------------
# Retry / failure
# ---------------------------------------------------------------------------

def test_recommend_retries_on_bad_json() -> None:
    good = _recs({"venue_id": 1, "name": "NeurIPS", "reason": "Core ML."},
                 {"venue_id": 2, "name": "ICML", "reason": "Good fit."},
                 {"venue_id": None, "name": "ICLR", "reason": "Deep learning."})
    mock = MagicMock()
    mock.complete.side_effect = ["not json", good]
    results = VenueRecommender(client=mock).recommend(_SNIPPET, _OPTIONS)
    assert len(results) == 3
    assert mock.complete.call_count == 2


def test_recommend_returns_empty_list_on_failure() -> None:
    mock = MagicMock()
    mock.complete.return_value = "bad"
    results = VenueRecommender(client=mock).recommend(_SNIPPET, _OPTIONS)
    assert results == []

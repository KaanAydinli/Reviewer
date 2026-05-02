from __future__ import annotations

import json
from unittest.mock import MagicMock, patch

import pytest

from backend.app.paper_analysis.recommender.template_url_recommender import (
    TemplateUrlRecommender,
    VenueLinks,
    _extract_url,
    _is_reachable,
)


def _client(response: str) -> MagicMock:
    mock = MagicMock()
    mock.complete.return_value = response
    return mock


def _reachable(url: str) -> bool:
    return True


def _unreachable(url: str) -> bool:
    return False


# ---------------------------------------------------------------------------
# _extract_url
# ---------------------------------------------------------------------------

def test_extract_url_valid_https() -> None:
    assert _extract_url("https://example.com") == "https://example.com"


def test_extract_url_valid_http() -> None:
    assert _extract_url("http://example.com") == "http://example.com"


def test_extract_url_strips_whitespace() -> None:
    assert _extract_url("  https://example.com  ") == "https://example.com"


def test_extract_url_null_string() -> None:
    assert _extract_url("null") is None


def test_extract_url_none_string() -> None:
    assert _extract_url("none") is None


def test_extract_url_empty() -> None:
    assert _extract_url("") is None


def test_extract_url_non_string() -> None:
    assert _extract_url(123) is None  # type: ignore[arg-type]


def test_extract_url_no_scheme() -> None:
    assert _extract_url("overleaf.com/latex/templates/neurips") is None


# ---------------------------------------------------------------------------
# _is_reachable — unit-tested with mocked httpx
# ---------------------------------------------------------------------------

def test_is_reachable_200() -> None:
    with patch("backend.app.paper_analysis.recommender.template_url_recommender.httpx.Client") as MockClient:
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        MockClient.return_value.__enter__.return_value.head.return_value = mock_resp
        assert _is_reachable("https://example.com") is True


def test_is_reachable_404() -> None:
    with patch("backend.app.paper_analysis.recommender.template_url_recommender.httpx.Client") as MockClient:
        mock_resp = MagicMock()
        mock_resp.status_code = 404
        MockClient.return_value.__enter__.return_value.head.return_value = mock_resp
        assert _is_reachable("https://example.com/missing") is False


def test_is_reachable_405_falls_back_to_get() -> None:
    with patch("backend.app.paper_analysis.recommender.template_url_recommender.httpx.Client") as MockClient:
        head_resp = MagicMock(status_code=405)
        get_resp = MagicMock(status_code=200)
        inst = MockClient.return_value.__enter__.return_value
        inst.head.return_value = head_resp
        inst.get.return_value = get_resp
        assert _is_reachable("https://example.com") is True
        inst.get.assert_called_once()


def test_is_reachable_network_error() -> None:
    with patch("backend.app.paper_analysis.recommender.template_url_recommender.httpx.Client") as MockClient:
        MockClient.return_value.__enter__.return_value.head.side_effect = Exception("timeout")
        assert _is_reachable("https://unreachable.example") is False


# ---------------------------------------------------------------------------
# TemplateUrlRecommender.suggest_links
# ---------------------------------------------------------------------------

def test_suggest_links_both_reachable() -> None:
    payload = json.dumps({
        "venue_url": "https://neurips.cc",
        "template_url": "https://www.overleaf.com/latex/templates/neurips-2024",
    })
    with patch(
        "backend.app.paper_analysis.recommender.template_url_recommender._is_reachable",
        side_effect=_reachable,
    ):
        links = TemplateUrlRecommender(client=_client(payload)).suggest_links("NeurIPS")
    assert links.venue_url == "https://neurips.cc"
    assert links.template_url == "https://www.overleaf.com/latex/templates/neurips-2024"


def test_suggest_links_template_url_unreachable() -> None:
    payload = json.dumps({
        "venue_url": "https://neurips.cc",
        "template_url": "https://www.overleaf.com/latex/templates/neurips-bad",
    })
    def selective(url: str) -> bool:
        return "overleaf" not in url

    with patch(
        "backend.app.paper_analysis.recommender.template_url_recommender._is_reachable",
        side_effect=selective,
    ):
        links = TemplateUrlRecommender(client=_client(payload)).suggest_links("NeurIPS")
    assert links.venue_url == "https://neurips.cc"
    assert links.template_url is None


def test_suggest_links_null_template_url() -> None:
    payload = json.dumps({"venue_url": "https://neurips.cc", "template_url": "null"})
    with patch(
        "backend.app.paper_analysis.recommender.template_url_recommender._is_reachable",
        side_effect=_reachable,
    ):
        links = TemplateUrlRecommender(client=_client(payload)).suggest_links("NeurIPS")
    assert links.venue_url == "https://neurips.cc"
    assert links.template_url is None


def test_suggest_links_strips_markdown_fences() -> None:
    payload = "```json\n" + json.dumps({
        "venue_url": "https://icml.cc",
        "template_url": "null",
    }) + "\n```"
    with patch(
        "backend.app.paper_analysis.recommender.template_url_recommender._is_reachable",
        side_effect=_reachable,
    ):
        links = TemplateUrlRecommender(client=_client(payload)).suggest_links("ICML")
    assert links.venue_url == "https://icml.cc"


def test_suggest_links_retries_on_bad_json() -> None:
    good = json.dumps({"venue_url": "https://icml.cc", "template_url": "null"})
    mock = MagicMock()
    mock.complete.side_effect = ["not json", good]
    with patch(
        "backend.app.paper_analysis.recommender.template_url_recommender._is_reachable",
        side_effect=_reachable,
    ):
        links = TemplateUrlRecommender(client=mock).suggest_links("ICML")
    assert links.venue_url == "https://icml.cc"
    assert mock.complete.call_count == 2


def test_suggest_links_returns_empty_on_all_failures() -> None:
    mock = MagicMock()
    mock.complete.return_value = "total garbage"
    links = TemplateUrlRecommender(client=mock).suggest_links("Unknown Conference")
    assert links.venue_url is None
    assert links.template_url is None


def test_suggest_links_prompt_mentions_overleaf() -> None:
    mock = MagicMock()
    mock.complete.return_value = json.dumps({"venue_url": "null", "template_url": "null"})
    with patch(
        "backend.app.paper_analysis.recommender.template_url_recommender._is_reachable",
        side_effect=_reachable,
    ):
        TemplateUrlRecommender(client=mock).suggest_links("ACL")
    prompt = mock.complete.call_args[0][0]
    assert "overleaf.com/latex/templates" in prompt

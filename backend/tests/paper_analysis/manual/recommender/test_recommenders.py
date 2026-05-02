"""
Manual end-to-end tests for all recommender components.

These make real LLM API calls and (for template URL) real HTTP requests.

Run with:
    pytest backend/tests/paper_analysis/manual/recommender/ --manual -s -v

Each test prints its output so you can inspect the LLM's choices.
"""
from __future__ import annotations

import pytest

from backend.app.paper_analysis.recommender.tag_recommender import TagOption, TagRecommender
from backend.app.paper_analysis.recommender.template_url_recommender import TemplateUrlRecommender
from backend.app.paper_analysis.recommender.type_recommender import TypeRecommender, VenueContext
from backend.app.paper_analysis.recommender.venue_recommender import VenueOption, VenueRecommender

_SNIPPET = """\
We present a novel transformer-based architecture for named entity recognition (NER) in biomedical text.
Our model achieves state-of-the-art performance on the BioNLP 2023 shared task benchmark, outperforming
previous methods by 3.2 F1 points. We introduce a span-level attention mechanism that captures long-range
dependencies between entity mentions. Experiments on five datasets confirm that the approach generalises
across domains including clinical notes and scientific abstracts.
"""

_TAG_OPTIONS = [
    TagOption(id=1, slug="machine-learning", name="Machine Learning",
              description="Papers about ML methods, architectures, or theory."),
    TagOption(id=2, slug="nlp", name="Natural Language Processing",
              description="Papers about language models, text understanding, or generation."),
    TagOption(id=3, slug="bioinformatics", name="Bioinformatics",
              description="Papers applying computation to biological or medical data."),
    TagOption(id=4, slug="cv", name="Computer Vision",
              description="Papers about image or video understanding."),
]

_VENUE_OPTIONS = [
    VenueOption(id=1, name="ACL", description="Annual Meeting of the Association for Computational Linguistics.", has_template=True),
    VenueOption(id=2, name="EMNLP", description="Empirical Methods in Natural Language Processing.", has_template=True),
    VenueOption(id=3, name="NeurIPS", description="Neural Information Processing Systems.", has_template=True),
    VenueOption(id=4, name="BioNLP Workshop", description="Workshop on biomedical NLP at ACL.", has_template=False),
]


# ---------------------------------------------------------------------------
# Tag recommender
# ---------------------------------------------------------------------------

def test_tag_recommender_live() -> None:
    rec = TagRecommender().recommend(_SNIPPET, _TAG_OPTIONS)

    print("\n--- TagRecommender ---")
    if rec:
        print(f"  slug   : {rec.tag_slug}")
        print(f"  name   : {rec.tag_name}")
        print(f"  reason : {rec.reason}")
    else:
        print("  result : None (LLM failed)")

    assert rec is not None, "TagRecommender returned None — LLM may be down or prompt broken"
    assert rec.tag_slug in {o.slug for o in _TAG_OPTIONS}


# ---------------------------------------------------------------------------
# Type recommender (no venue context)
# ---------------------------------------------------------------------------

def test_type_recommender_live_no_venue() -> None:
    rec = TypeRecommender().recommend(_SNIPPET)

    print("\n--- TypeRecommender (no venue) ---")
    if rec:
        print(f"  type   : {rec.paper_type}")
        print(f"  reason : {rec.reason}")
    else:
        print("  result : None")

    assert rec is not None


# ---------------------------------------------------------------------------
# Type recommender (with venue context)
# ---------------------------------------------------------------------------

def test_type_recommender_live_with_venue() -> None:
    venue = VenueContext(name="ACL", description="Annual NLP conference; accepts 8-page long papers and 4-page short papers.")
    rec = TypeRecommender().recommend(_SNIPPET, venue=venue)

    print("\n--- TypeRecommender (with ACL venue context) ---")
    if rec:
        print(f"  type   : {rec.paper_type}")
        print(f"  reason : {rec.reason}")
    else:
        print("  result : None")

    assert rec is not None


# ---------------------------------------------------------------------------
# Venue recommender
# ---------------------------------------------------------------------------

def test_venue_recommender_live() -> None:
    results = VenueRecommender().recommend(_SNIPPET, _VENUE_OPTIONS)

    print("\n--- VenueRecommender ---")
    for r in results:
        marker = f"[DB id={r.venue_id}]" if r.venue_id else "[external]"
        print(f"  {marker} {r.name} — {r.reason}")

    assert len(results) > 0, "VenueRecommender returned no results"


def test_venue_recommender_live_with_current_venue() -> None:
    results = VenueRecommender().recommend(
        _SNIPPET, _VENUE_OPTIONS,
        current_venue_name="ACL",
        current_venue_description="Annual NLP conference.",
    )

    print("\n--- VenueRecommender (excluding ACL) ---")
    for r in results:
        marker = f"[DB id={r.venue_id}]" if r.venue_id else "[external]"
        print(f"  {marker} {r.name} — {r.reason}")

    names = [r.name for r in results]
    assert "ACL" not in names, "ACL should have been excluded as it is the current venue"


# ---------------------------------------------------------------------------
# Template URL recommender (makes real HTTP requests)
# ---------------------------------------------------------------------------

def test_template_url_recommender_live() -> None:
    links = TemplateUrlRecommender().suggest_links("NeurIPS")

    print("\n--- TemplateUrlRecommender (NeurIPS) ---")
    print(f"  venue_url    : {links.venue_url}")
    print(f"  template_url : {links.template_url}")

    # At minimum we expect the venue homepage to be findable
    assert links.venue_url is not None, (
        "Expected a reachable NeurIPS homepage URL — "
        f"LLM returned None or URL was unreachable. template_url={links.template_url}"
    )


def test_template_url_recommender_overleaf_format() -> None:
    links = TemplateUrlRecommender().suggest_links("NeurIPS")

    print("\n--- TemplateUrlRecommender overleaf check (NeurIPS) ---")
    print(f"  template_url : {links.template_url}")

    if links.template_url:
        assert "overleaf.com" in links.template_url, (
            f"template_url should be an Overleaf link, got: {links.template_url}"
        )
    else:
        pytest.skip("LLM could not find a reachable Overleaf template for NeurIPS — soft skip")

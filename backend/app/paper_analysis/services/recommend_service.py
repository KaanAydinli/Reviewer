from __future__ import annotations

import uuid
from concurrent.futures import ThreadPoolExecutor, as_completed

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.db import paper_repository
from ..database.models import PaperTag, ReviewPaper, Venue
from ..recommender.tag_recommender import TagOption, TagRecommender
from ..recommender.template_url_recommender import TemplateUrlRecommender
from ..recommender.type_recommender import TypeRecommender, VenueContext
from ..recommender.venue_recommender import VenueOption, VenueRecommender
from ..schemas import (
    PaperRecommendationsOut,
    TagRecommendationOut,
    TypeRecommendationOut,
    VenueRecommendationItem,
)
from .parse_service import parse_paper


# ---------- Service functions ----------

def recommend(
    db: Session,
    paper_id: uuid.UUID,
    current_venue_id: int | None,
    force: bool = False,
) -> PaperRecommendationsOut:
    """Build and cache AI suggestions for the paper's tag, type, and venue."""
    paper = db.get(ReviewPaper, paper_id)
    if not paper:
        raise HTTPException(status_code=404, detail="Paper not found")

    if not force:
        paper_row = paper_repository.get_paper(str(paper_id))
        if paper_row and paper_row.get("ai_suggestions"):
            return PaperRecommendationsOut.model_validate(paper_row["ai_suggestions"])

    parse_out = parse_paper(db, paper_id)
    snippet = parse_out.content_snippet
    if not snippet:
        raise HTTPException(status_code=422, detail="Could not extract content from paper")

    tags = db.query(PaperTag).order_by(PaperTag.id).all()
    tag_options = [TagOption(id=t.id, slug=t.slug, name=t.name, description=t.description or "") for t in tags]

    venues = db.query(Venue).filter_by(is_active=True).all()
    venue_options = [
        VenueOption(
            id=v.id,
            name=v.name,
            description=v.description,
            has_template=v.template_id is not None,
        )
        for v in venues
    ]

    current_venue: Venue | None = None
    if current_venue_id:
        current_venue = db.get(Venue, current_venue_id)

    venue_context = VenueContext(
        name=current_venue.name,
        description=current_venue.description,
    ) if current_venue else None

    tag_result = None
    type_result = None
    venue_results: list[VenueRecommendationItem] = []

    # Run the recommenders independently so one failure does not blank the whole response.
    with ThreadPoolExecutor(max_workers=3) as pool:
        futures = {
            pool.submit(TagRecommender().recommend, snippet, tag_options): "tag",
            pool.submit(TypeRecommender().recommend, snippet, venue_context): "type",
            pool.submit(
                VenueRecommender().recommend,
                snippet,
                venue_options,
                current_venue.name if current_venue else None,
                current_venue.description if current_venue else None,
            ): "venue",
        }
        for future in as_completed(futures):
            key = futures[future]
            try:
                result = future.result()
            except Exception:
                result = None
            if key == "tag":
                tag_result = result
            elif key == "type":
                type_result = result
            elif key == "venue":
                venue_results = [
                    VenueRecommendationItem(
                        venue_id=r.venue_id,
                        name=r.name,
                        description=r.description,
                        reason=r.reason,
                        has_template=r.has_template,
                        venue_url=None,
                        template_url=None,
                    )
                    for r in (result or [])
                ]

    # Fire link lookup in parallel for external venues (no DB entry)
    external_indices = [i for i, v in enumerate(venue_results) if v.venue_id is None]
    if external_indices:
        url_recommender = TemplateUrlRecommender()
        with ThreadPoolExecutor(max_workers=len(external_indices)) as pool:
            url_futures = {
                pool.submit(url_recommender.suggest_links, venue_results[i].name): i
                for i in external_indices
            }
            for future in as_completed(url_futures):
                idx = url_futures[future]
                try:
                    links = future.result()
                    venue_results[idx].venue_url = links.venue_url
                    venue_results[idx].template_url = links.template_url
                except Exception:
                    pass

    out = PaperRecommendationsOut(
        tag=TagRecommendationOut(
            tag_id=tag_result.tag_id,
            tag_slug=tag_result.tag_slug,
            tag_name=tag_result.tag_name,
            reason=tag_result.reason,
        ) if tag_result else None,
        paper_type=TypeRecommendationOut(
            paper_type=type_result.paper_type,
            reason=type_result.reason,
        ) if type_result else None,
        venues=venue_results,
    )

    try:
        paper_repository.update_paper_ai_suggestions(
            str(paper_id), out.model_dump(mode="json")
        )
    except Exception:
        pass  # caching is best-effort; don't fail the request

    return out

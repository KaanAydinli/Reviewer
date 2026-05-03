from __future__ import annotations

import shutil
import uuid
from pathlib import Path

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ..database.models import ReviewPaper
from ..git_loader.constants import PARSE_SNIPPET_WORD_LIMIT, SNAPSHOTS_DIR
from ..git_loader.git_project_loader import GitProjectLoader
from ..models.enums import SectionType
from ..models.latex_object import LatexEnvironment, LatexObject, LatexText
from ..models.paper import Paper
from ..models.profiles import VenueProfile
from ..models.specs import FormatSpec, ReferenceSpec
from ..parser.paper_parser import PaperParser
from ..parser.project_loader import OverleafProjectLoader
from ..schemas import PaperParseOut
from .template_service import _accept_invite_via_ai
from app.db import paper_repository

_BLANK_VENUE_PROFILE = VenueProfile(
    id="__parse_only__",
    format_spec=FormatSpec(id="__parse_only__", style_id="__parse_only__"),
    reference_spec=ReferenceSpec(id="__parse_only__"),
)


def parse_paper(db: Session, paper_id: uuid.UUID, force: bool = False) -> PaperParseOut:
    paper = db.get(ReviewPaper, paper_id)
    if not paper:
        raise HTTPException(status_code=404, detail="Paper not found")

    if not force:
        paper_row = paper_repository.get_paper(str(paper_id))
        if paper_row and paper_row.get("paper_parse_cache"):
            return PaperParseOut.model_validate(paper_row["paper_parse_cache"])

    project_id = GitProjectLoader.extract_project_id(paper.overleaf_url)
    if not project_id:
        raise HTTPException(status_code=422, detail="Could not parse Overleaf project ID from paper URL")

    cached_path = Path(paper.local_path) if paper.local_path else SNAPSHOTS_DIR / "papers" / str(paper.id)
    needs_clone = not (cached_path / ".git").exists()
    if needs_clone:
        _accept_invite_via_ai(paper.overleaf_invite_url)

    load_result = GitProjectLoader().load_or_pull(
        project_id,
        cached_path=cached_path,
        main_file=paper.main_tex_path or None,
    )
    if not load_result.success:
        msgs = "; ".join(i.message for i in load_result.issues)
        raise HTTPException(status_code=422, detail=f"Could not load project: {msgs}")

    if not paper.local_path:
        paper.local_path = str(cached_path)
        db.commit()

    parse_result = PaperParser().parse(
        paper_id=str(paper.id),
        project=load_result.project,
        venue_profile=_BLANK_VENUE_PROFILE,
    )
    p = parse_result.paper

    abstract_text = _extract_abstract_text(p)
    snippet = abstract_text if abstract_text else _first_n_words(p, PARSE_SNIPPET_WORD_LIMIT)

    section_names = [
        s.title.value
        for s in (p.sections.value or [])
        if s.title.value and s.type != SectionType.ABSTRACT
    ]

    out = PaperParseOut(
        title=p.metadata.title.value or None,
        abstract=abstract_text or None,
        content_snippet=snippet,
        section_names=section_names,
        page_count=p.page_count.value or None,
        word_count=p.word_count.value or None,
        abstract_word_count=p.abstract_word_count.value or None,
        issues=[i.message for i in parse_result.issues],
    )

    try:
        paper_repository.update_paper_parse_cache(str(paper_id), out.model_dump(mode="json"))
    except Exception:
        pass  # caching is best-effort

    return out


# ------------------------------------------------------------------
# Helpers
# ------------------------------------------------------------------

def _extract_abstract_text(paper: Paper) -> str:
    abstract_section = paper.get_section_by_type(SectionType.ABSTRACT)
    if not abstract_section:
        return ""
    return _nodes_to_plain_text(abstract_section.body.value or []).strip()


def _first_n_words(paper: Paper, limit: int) -> str:
    words: list[str] = []
    for section in (paper.sections.value or []):
        if section.type == SectionType.ABSTRACT:
            continue
        text = _nodes_to_plain_text(section.body.value or [])
        words.extend(text.split())
        if len(words) >= limit:
            break
    return " ".join(words[:limit])


def _nodes_to_plain_text(nodes: list[LatexObject]) -> str:
    parts: list[str] = []
    for node in nodes:
        if isinstance(node, LatexText):
            parts.append(node.content)
        elif isinstance(node, LatexEnvironment):
            parts.append(_nodes_to_plain_text(node.children))
    return " ".join(p for p in parts if p.strip())

from __future__ import annotations

import uuid

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ..database.models import ReviewPaper
from ..git_loader.constants import PAPER_SNAPSHOTS_DIR, PARSE_SNIPPET_WORD_LIMIT
from ..git_loader.git_project_loader import GitProjectLoader
from ..models.enums import SectionType
from ..models.latex_object import LatexEnvironment, LatexObject, LatexText
from ..models.paper import Paper
from ..models.profiles import VenueProfile
from ..models.specs import FormatSpec, ReferenceSpec
from ..parser.paper_parser import PaperParser
from ..parser.project_loader import OverleafProjectLoader
from ..schemas import PaperParseOut
from ..storage import download_paper_to_directory, upload_paper_directory
from .template_service import _accept_invite_via_ai
from app.db import paper_repository

# ---------- Parse-only venue profile ----------

_BLANK_VENUE_PROFILE = VenueProfile(
    id="__parse_only__",
    format_spec=FormatSpec(id="__parse_only__", style_id="__parse_only__"),
    reference_spec=ReferenceSpec(id="__parse_only__"),
)


# ---------- Service functions ----------

def parse_paper(db: Session, paper_id: uuid.UUID, force: bool = False) -> PaperParseOut:
    """Parse a paper and cache a lightweight preview payload on the review record."""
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

    paper_id = str(paper.id)

    snapshot_dir = PAPER_SNAPSHOTS_DIR / paper_id

    # Prefer the persistent local snapshot when it already exists.
    if snapshot_dir.exists():
        load_result = OverleafProjectLoader().load(
            str(snapshot_dir),
            main_file=paper.main_tex_path or None,
            project_name=project_id,
        )
        if load_result.success:
            return _build_parse_out(paper_id, load_result)

    # Try Supabase snapshot next and restore it into the snapshot dir.
    if paper.local_path:
        try:
            download_paper_to_directory(paper_id, snapshot_dir)
            load_result = OverleafProjectLoader().load(
                str(snapshot_dir),
                main_file=paper.main_tex_path or None,
                project_name=project_id,
            )
            if load_result.success:
                return _build_parse_out(paper_id, load_result)
        except Exception:
            pass  # fall through to re-clone

    # Clone fresh into the persistent snapshot dir, then upload to Supabase.
    _accept_invite_via_ai(paper.overleaf_invite_url)
    load_result = GitProjectLoader().load_or_pull(
        project_id,
        cached_path=snapshot_dir,
        main_file=paper.main_tex_path or None,
    )
    if not load_result.success:
        msgs = "; ".join(i.message for i in load_result.issues)
        raise HTTPException(status_code=422, detail=f"Could not load project: {msgs}")

    if snapshot_dir.exists():
        try:
            upload_paper_directory(paper_id, snapshot_dir)
            paper.local_path = f"{paper_id}.zip"
            db.commit()
        except Exception:
            pass

    return _build_parse_out(paper_id, load_result)


# ---------- Helpers ----------

def _build_parse_out(paper_id: str, load_result) -> PaperParseOut:
    """Convert a loaded project into the cached parse-preview payload."""
    parse_result = PaperParser().parse(
        paper_id=paper_id,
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
        paper_repository.update_paper_parse_cache(paper_id, out.model_dump(mode="json"))
    except Exception:
        pass

    return out


def _extract_abstract_text(paper: Paper) -> str:
    """Extract the abstract section as plain text."""
    abstract_section = paper.get_section_by_type(SectionType.ABSTRACT)
    if not abstract_section:
        return ""
    return _nodes_to_plain_text(abstract_section.body.value or []).strip()


def _first_n_words(paper: Paper, limit: int) -> str:
    """Build a fallback snippet from the first visible words outside the abstract."""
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
    """Flatten text-bearing nodes into a single whitespace-normalized string."""
    parts: list[str] = []
    for node in nodes:
        if isinstance(node, LatexText):
            parts.append(node.content)
        elif isinstance(node, LatexEnvironment):
            parts.append(_nodes_to_plain_text(node.children))
    return " ".join(p for p in parts if p.strip())

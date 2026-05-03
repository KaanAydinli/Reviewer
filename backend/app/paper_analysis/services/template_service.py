from __future__ import annotations

import os
import re
import uuid

import httpx
from fastapi import HTTPException
from sqlalchemy.orm import Session

from ..database.models import Template
from ..git_loader.constants import TEMPLATE_SNAPSHOTS_DIR
from ..git_loader.git_project_loader import GitProjectLoader
from ..storage import download_template_to_directory, upload_template_directory, template_zip_path
from ..models.project import OverleafProject
from ..parser.project_loader import OverleafProjectLoader
from ..parser.template_spec_extractor import TemplateSpecExtractor
from ..schemas import (
    FormatSpecIn,
    TemplateBibStylesRequest,
    TemplateCreateRequest,
    TemplateCopyRequest,
    TemplateExtractOut,
    TemplateOut,
    TemplateRegisterRequest,
    TemplateRetryRequest,
)
from ..template_enhancer.llm_template_enhancer import LLMTemplateEnhancer
from ..template_enhancer.models import SpecDraft as EnhancerSpecDraft


def _to_out(t: Template) -> TemplateOut:
    return TemplateOut(
        id=t.id,
        name=t.name,
        slug=t.slug,
        git_url=t.git_url,
        invite_url=t.invite_url,
        main_file=t.main_file,
        spec_override=FormatSpecIn(**t.spec_override) if t.spec_override else None,
        detected_bib_style=t.detected_bib_style,
        detected_bib_style_confidence=t.detected_bib_style_confidence,
        accepted_bib_styles=t.accepted_bib_styles or [],
        unresolvable=t.unresolvable or [],
        status=t.status,
        is_system=t.is_system,
        created_by=t.created_by,
        last_synced_at=t.last_synced_at,
        created_at=t.created_at,
    )


def _make_slug(name: str) -> str:
    base = re.sub(r'[^a-z0-9]+', '-', name.lower()).strip('-')
    return f"{base}-{uuid.uuid4().hex[:6]}"


def get_all(db: Session, lab_id: str | None = None) -> list[TemplateOut]:
    q = db.query(Template)
    if lab_id:
        q = q.filter((Template.is_system == True) | (Template.created_by == lab_id))
    else:
        q = q.filter(Template.is_system == True)
    return [_to_out(t) for t in q.order_by(Template.name).all()]


def create(db: Session, body: TemplateCreateRequest) -> TemplateOut:
    template = Template(
        name=body.name,
        slug=_make_slug(body.name),
        git_url=body.git_url,
        invite_url=body.invite_url,
        is_system=body.is_system,
    )
    db.add(template)
    db.commit()
    db.refresh(template)
    return _to_out(template)


def delete(db: Session, template_id: int) -> None:
    template = db.get(Template, template_id)
    if not template:
        raise HTTPException(status_code=404, detail="Template not found")

    from ..database.models import FormatSpec, Venue as VenueModel
    attached = db.query(VenueModel).filter_by(template_id=template_id).all()
    if attached:
        names = ", ".join(v.name for v in attached)
        raise HTTPException(
            status_code=409,
            detail=f"Cannot delete: the following venue(s) are connected — {names}.",
        )

    # Clean up orphaned format specs sourced from this template
    orphaned_specs = db.query(FormatSpec).filter_by(source_template_id=template_id).all()
    for fs in orphaned_specs:
        db.delete(fs)

    db.delete(template)
    db.commit()


def register(db: Session, body: TemplateRegisterRequest) -> TemplateExtractOut:
    """
    One-shot registration:
      1. Parse project ID from any Overleaf URL format
      2. If a failed/pending template already exists for this URL + owner, retry it
      3. Call ai/ service to navigate to invite URL (auto-accepts the invite)
      4. Create template DB record
      5. Git clone → snapshot → extract spec
      6. Return full TemplateExtractOut
    """
    project_id = GitProjectLoader.extract_project_id(body.overleaf_input)
    if not project_id:
        raise HTTPException(
            status_code=422,
            detail="Could not parse an Overleaf project ID from the URL you provided.",
        )

    git_url = f"https://git.overleaf.com/{project_id}"

    existing = _find_existing_template(db, git_url, lab_id=body.lab_id, is_system=body.is_system)
    if existing:
        if existing.status == "ready":
            raise HTTPException(
                status_code=409,
                detail=(
                    f"A ready template already exists for this Overleaf URL (id={existing.id}). "
                    "Use the retry or copy endpoint if you want to re-extract or duplicate it."
                ),
            )
        # Reuse the existing failed/pending entry — update name and invite URL in case they changed
        existing.name = body.name
        existing.invite_url = body.invite_url
        db.commit()
        return retry(db, existing.id)

    # No existing entry — create a new DB record so failures are traceable
    template = Template(
        name=body.name,
        slug=_make_slug(body.name),
        git_url=git_url,
        invite_url=body.invite_url,
        is_system=body.is_system,
        created_by=body.lab_id,
        status="pending",
    )
    db.add(template)
    db.commit()
    db.refresh(template)

    try:
        _accept_invite_via_ai(body.invite_url)
    except HTTPException:
        template.status = "failed"
        db.commit()
        raise

    return extract(db, template.id)


def _find_existing_template(
    db: Session,
    git_url: str,
    lab_id: str | None,
    is_system: bool,
) -> Template | None:
    q = db.query(Template).filter(Template.git_url == git_url)
    if is_system:
        q = q.filter(Template.is_system == True)
    else:
        q = q.filter(Template.created_by == lab_id)
    return q.first()


def retry(db: Session, template_id: int, body: TemplateRetryRequest | None = None) -> TemplateExtractOut:
    """Re-run registration for a pending/failed template using stored invite_url."""
    template = db.get(Template, template_id)
    if not template:
        raise HTTPException(status_code=404, detail="Template not found")

    if body and body.main_file:
        template.main_file = body.main_file

    template.spec_override = None  # clear so fresh LLM output comes through
    template.status = "pending"
    db.commit()

    try:
        if not template.local_path and template.invite_url:
            _accept_invite_via_ai(template.invite_url)
    except HTTPException:
        template.status = "failed"
        db.commit()
        raise

    return extract(db, template_id, force=True)


def copy(db: Session, template_id: int, body: TemplateCopyRequest) -> TemplateExtractOut:
    """Duplicate a template under a new name/slug, optionally with a different main file."""
    source = db.get(Template, template_id)
    if not source:
        raise HTTPException(status_code=404, detail="Template not found")

    new_template = Template(
        name=body.name,
        slug=_make_slug(body.name),
        git_url=source.git_url,
        invite_url=source.invite_url,
        local_path=source.local_path,  # reuse snapshot — no re-clone needed
        main_file=body.main_file or source.main_file,
        is_system=False,
        created_by=body.lab_id,
        status="pending",
    )
    db.add(new_template)
    db.commit()
    db.refresh(new_template)

    return extract(db, new_template.id, force=True)


def get_main_file_candidates(db: Session, template_id: int) -> list[str]:
    template = db.get(Template, template_id)
    if not template:
        raise HTTPException(status_code=404, detail="Template not found")

    result = _load_project_result(template, db=db, main_file=None)
    if result.success and result.project:
        return [result.project.main_tex_file.path]
    if result.candidates:
        return result.candidates

    msgs = "; ".join(i.message for i in result.issues) or "Could not detect main tex candidates."
    raise HTTPException(status_code=422, detail=msgs)


def update_bib_styles(db: Session, template_id: int, body: TemplateBibStylesRequest) -> TemplateOut:
    template = db.get(Template, template_id)
    if not template:
        raise HTTPException(status_code=404, detail="Template not found")
    template.accepted_bib_styles = body.accepted_bib_styles or None
    db.commit()
    return _to_out(template)


def update_spec(db: Session, template_id: int, spec: FormatSpecIn) -> TemplateOut:
    template = db.get(Template, template_id)
    if not template:
        raise HTTPException(status_code=404, detail="Template not found")
    if template.is_system:
        raise HTTPException(status_code=403, detail="System templates cannot be edited.")
    template.spec_override = spec.model_dump(exclude_none=True)
    db.commit()
    return _to_out(template)


def extract(db: Session, template_id: int, force: bool = False, main_file: str | None = None) -> TemplateExtractOut:
    template = db.get(Template, template_id)
    if not template:
        raise HTTPException(status_code=404, detail="Template not found")

    # Return cached result if we already have one — skip LLM entirely (unless main_file override)
    if not force and not main_file and template.status == "ready" and template.spec_override:
        cached_spec = FormatSpecIn(**template.spec_override)
        return TemplateExtractOut(
            **_to_out(template).model_dump(),
            format_spec_draft=cached_spec,
        )

    if main_file:
        template.main_file = main_file
        db.flush()

    try:
        project = _load_project(template, db=db)

        main_content = _main_tex_content(project)
        extractor_draft = TemplateSpecExtractor().extract(main_content, style_id=template.slug)

        enhancer_input = EnhancerSpecDraft(
            spec=extractor_draft.spec,
            unresolvable=extractor_draft.unresolvable,
            detected_bib_style=extractor_draft.detected_bib_style,
        )
        enhanced = LLMTemplateEnhancer().enhance(enhancer_input, project)

        spec = enhanced.spec
        format_spec_draft = FormatSpecIn(
            required_document_class=spec.required_document_class,
            required_class_options=spec.required_class_options or None,
            forbidden_class_options=spec.forbidden_class_options or None,
            required_packages=spec.required_packages or None,
            forbidden_packages=spec.forbidden_packages or None,
            required_font_size_pt=spec.required_font_size_pt,
            required_column_count=spec.required_column_count,
            required_paper_size=spec.required_paper_size,
            max_pages=spec.max_pages,
            max_words=spec.max_words,
            required_sections=spec.required_sections or None,
            section_order=spec.section_order or None,
            llm_inferred=enhanced.llm_inferred or None,
            llm_notes=enhanced.llm_notes or None,
        )

        template.spec_override = format_spec_draft.model_dump(exclude_none=True)
        template.detected_bib_style = enhanced.detected_bib_style.value
        template.detected_bib_style_confidence = enhanced.detected_bib_style.confidence
        template.unresolvable = enhanced.unresolvable or []
        if enhanced.detected_bib_style.value and (force or main_file or not template.accepted_bib_styles):
            template.accepted_bib_styles = [enhanced.detected_bib_style.value]
        template.status = "ready"
        db.commit()

        return TemplateExtractOut(
            **_to_out(template).model_dump(),
            format_spec_draft=format_spec_draft,
        )
    except HTTPException:
        template.status = "failed"
        db.commit()
        raise


def _accept_invite_via_ai(invite_url: str) -> None:
    """Navigate to the Overleaf invite URL via the Playwright service, which auto-accepts the invite."""
    ai_url = os.getenv("AI_SERVICE_URL", "http://localhost:2500")
    secret = os.getenv("PLAYWRIGHT_HANDSHAKE_SECRET", "").strip()
    header_name = os.getenv("PLAYWRIGHT_HANDSHAKE_HEADER", "x-playwright-handshake")

    if not secret:
        raise HTTPException(
            status_code=503,
            detail="PLAYWRIGHT_HANDSHAKE_SECRET is not configured — cannot accept Overleaf invite.",
        )

    try:
        resp = httpx.post(
            f"{ai_url}/api/project/accept-invite",
            json={"projectUrl": invite_url},
            headers={header_name: secret},
            timeout=60.0,
        )
    except httpx.RequestError:
        raise HTTPException(status_code=502, detail="Could not reach the automation service. Make sure it is running.")

    if resp.status_code != 200:
        raise HTTPException(
            status_code=502,
            detail=(
                "Could not accept the Overleaf invite. "
                "Make sure the invite link is correct and that the bot account has been invited as a collaborator."
            ),
        )


def _load_project(template: Template, db: Session | None = None) -> OverleafProject:
    result = _load_project_result(template, db=db, main_file=template.main_file or None)

    if not result.success:
        msgs = "; ".join(i.message for i in result.issues)
        if result.candidates:
            if len(result.candidates) == 1:
                auto = result.candidates[0]
                if db is not None:
                    template.main_file = auto
                    db.commit()
                retry = _load_project_result(template, db=db, main_file=auto)
                if retry.success:
                    return retry.project
            raise HTTPException(
                status_code=409,
                detail={
                    "message": msgs,
                    "candidates": result.candidates,
                    "template_id": template.id,
                },
            )
        raise HTTPException(status_code=422, detail=f"Could not load template: {msgs}")

    return result.project


def _main_tex_content(project: OverleafProject) -> str:
    return project.main_tex_file.content


def _load_project_result(
    template: Template,
    db: Session | None = None,
    main_file: str | None = None,
):
    project_id = GitProjectLoader.extract_project_id(template.git_url)
    if not project_id:
        raise HTTPException(status_code=422, detail="Could not parse Overleaf project ID from git_url")
    snapshot_dir = TEMPLATE_SNAPSHOTS_DIR / project_id

    # Prefer the persistent local snapshot when it already exists.
    if snapshot_dir.exists():
        return OverleafProjectLoader().load(
            str(snapshot_dir),
            project_name=template.slug,
            main_file=main_file,
        )

    # Restore the Supabase snapshot into the persistent snapshot dir when available.
    if template.local_path:
        try:
            download_template_to_directory(project_id, snapshot_dir)
        except RuntimeError as exc:
            raise HTTPException(
                status_code=422,
                detail=f"Could not restore template from storage: {exc}",
            )
        return OverleafProjectLoader().load(
            str(snapshot_dir),
            project_name=template.slug,
            main_file=main_file,
        )

    # Clone fresh into the persistent snapshot dir, then upload to Supabase.
    result = GitProjectLoader().load_or_pull(
        project_id,
        cached_path=snapshot_dir,
        main_file=main_file,
        include_md=True,
    )
    if snapshot_dir.exists():
        try:
            upload_template_directory(project_id, snapshot_dir)
            if db is not None and not template.local_path:
                template.local_path = template_zip_path(project_id)
                db.commit()
        except RuntimeError:
            pass  # non-fatal — clone result still returned for this request

    return result

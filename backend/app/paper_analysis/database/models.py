from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    BigInteger,
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .base import Base


def _now() -> datetime:
    return datetime.now(timezone.utc)


class Lab(Base):
    __tablename__ = "lab_management_labs"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now)


class User(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now)


class Template(Base):
    __tablename__ = "templates"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    slug: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    git_url: Mapped[str] = mapped_column(Text, nullable=False)
    invite_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    local_path: Mapped[str | None] = mapped_column(Text, nullable=True)
    main_file: Mapped[str | None] = mapped_column(Text, nullable=True)
    spec_override: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    detected_bib_style: Mapped[str | None] = mapped_column(String(100), nullable=True)
    detected_bib_style_confidence: Mapped[float | None] = mapped_column(nullable=True)
    accepted_bib_styles: Mapped[list[str] | None] = mapped_column(ARRAY(Text), nullable=True)
    unresolvable: Mapped[list[str] | None] = mapped_column(ARRAY(Text), nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="pending")
    is_system: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_by: Mapped[str | None] = mapped_column(String(50), nullable=True)
    last_synced_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now)

    venues: Mapped[list[Venue]] = relationship("Venue", back_populates="template")
    format_specs: Mapped[list[FormatSpec]] = relationship("FormatSpec", back_populates="source_template")


class Venue(Base):
    __tablename__ = "venues"
    __table_args__ = (
        # system venues (lab_id IS NULL): globally unique slug
        Index("venues_slug_system_uidx", "slug", unique=True, postgresql_where=text("lab_id IS NULL")),
        # lab venues: unique slug per lab
        UniqueConstraint("slug", "lab_id", name="venues_slug_lab_uidx"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    slug: Mapped[str] = mapped_column(String(100), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    template_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("templates.id"), nullable=True)
    format_spec_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("format_specs.id"), nullable=True)
    reference_spec_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("reference_specs.id"), nullable=True)
    is_system: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    lab_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("lab_management_labs.id"), nullable=True)
    created_by: Mapped[str | None] = mapped_column(String(50), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now)

    template: Mapped[Template] = relationship("Template", back_populates="venues")
    format_spec: Mapped[FormatSpec | None] = relationship("FormatSpec", back_populates="venues", foreign_keys=[format_spec_id])
    reference_spec: Mapped[ReferenceSpec | None] = relationship("ReferenceSpec", back_populates="venues", foreign_keys=[reference_spec_id])
    papers: Mapped[list[ReviewPaper]] = relationship("ReviewPaper", back_populates="venue")


class FormatSpec(Base):
    __tablename__ = "format_specs"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    source_template_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("templates.id"), nullable=True)
    lab_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("lab_management_labs.id"), nullable=True)
    required_document_class: Mapped[str | None] = mapped_column(String(100), nullable=True)
    required_class_options: Mapped[list[str] | None] = mapped_column(ARRAY(Text), nullable=True)
    forbidden_class_options: Mapped[list[str] | None] = mapped_column(ARRAY(Text), nullable=True)
    allowed_class_options: Mapped[list[str] | None] = mapped_column(ARRAY(Text), nullable=True)
    required_packages: Mapped[list[str] | None] = mapped_column(ARRAY(Text), nullable=True)
    forbidden_packages: Mapped[list[str] | None] = mapped_column(ARRAY(Text), nullable=True)
    required_font_size_pt: Mapped[int | None] = mapped_column(Integer, nullable=True)
    required_column_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    required_paper_size: Mapped[str | None] = mapped_column(String(50), nullable=True)
    min_pages: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    max_pages: Mapped[int | None] = mapped_column(Integer, nullable=True)
    min_words: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    max_words: Mapped[int | None] = mapped_column(Integer, nullable=True)
    min_abstract_words: Mapped[int | None] = mapped_column(Integer, nullable=True)
    max_abstract_words: Mapped[int | None] = mapped_column(Integer, nullable=True)
    word_count_target: Mapped[str] = mapped_column(String(20), nullable=False, default="BODY")
    include_references_in_word_count: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    include_appendices_in_word_count: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    include_footnotes_in_word_count: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    title_required: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    min_authors: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    required_sections: Mapped[list[str] | None] = mapped_column(ARRAY(Text), nullable=True)
    section_order: Mapped[list[str] | None] = mapped_column(ARRAY(Text), nullable=True)
    allow_geometry_override: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    allow_margin_setlength: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    allow_line_spacing_override: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    allow_negative_vspace: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    allow_fontsize_override: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    llm_inferred: Mapped[list[str] | None] = mapped_column(ARRAY(Text), nullable=True)
    llm_notes: Mapped[list[str] | None] = mapped_column(ARRAY(Text), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now)

    venues: Mapped[list[Venue]] = relationship("Venue", back_populates="format_spec", foreign_keys="[Venue.format_spec_id]")
    source_template: Mapped[Template | None] = relationship("Template", back_populates="format_specs")


class CitationStyle(Base):
    __tablename__ = "citation_styles"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    slug: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)

    bibliography_names: Mapped[list[BibliographyName]] = relationship("BibliographyName", back_populates="citation_style")
    reference_spec_links: Mapped[list[ReferenceSpecAcceptedStyle]] = relationship("ReferenceSpecAcceptedStyle", back_populates="citation_style")


class BibliographyName(Base):
    __tablename__ = "bibliography_names"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    citation_style_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("citation_styles.id"), nullable=False)
    name: Mapped[str] = mapped_column(String(100), nullable=False)

    citation_style: Mapped[CitationStyle] = relationship("CitationStyle", back_populates="bibliography_names")


class ReferenceSpec(Base):
    __tablename__ = "reference_specs"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    lab_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("lab_management_labs.id"), nullable=True)
    citation_ordering: Mapped[str] = mapped_column(String(20), nullable=False, default="NONE")
    verify_via_crossref: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now)

    accepted_bib_styles: Mapped[list[str] | None] = mapped_column(ARRAY(Text), nullable=True)

    venues: Mapped[list[Venue]] = relationship("Venue", back_populates="reference_spec", foreign_keys="[Venue.reference_spec_id]")
    accepted_styles: Mapped[list[ReferenceSpecAcceptedStyle]] = relationship("ReferenceSpecAcceptedStyle", back_populates="reference_spec")


class ReferenceSpecAcceptedStyle(Base):
    __tablename__ = "reference_spec_accepted_styles"

    reference_spec_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("reference_specs.id"), primary_key=True)
    citation_style_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("citation_styles.id"), primary_key=True)

    reference_spec: Mapped[ReferenceSpec] = relationship("ReferenceSpec", back_populates="accepted_styles")
    citation_style: Mapped[CitationStyle] = relationship("CitationStyle", back_populates="reference_spec_links")


class MainPaper(Base):
    __tablename__ = "main_papers"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    created_by: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    lab_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("lab_management_labs.id"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now)

    authors: Mapped[list[MainPaperAuthor]] = relationship("MainPaperAuthor", back_populates="main_paper")
    reviewers: Mapped[list[MainPaperReviewer]] = relationship("MainPaperReviewer", back_populates="main_paper")


class MainPaperAuthor(Base):
    __tablename__ = "main_paper_authors"

    main_paper_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("main_papers.id"), primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), primary_key=True)

    main_paper: Mapped[MainPaper] = relationship("MainPaper", back_populates="authors")


class MainPaperReviewer(Base):
    __tablename__ = "main_paper_reviewers"

    main_paper_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("main_papers.id"), primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), primary_key=True)
    invitation_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("review_invitations.id"), nullable=False)

    main_paper: Mapped[MainPaper] = relationship("MainPaper", back_populates="reviewers")


class ReviewPaper(Base):
    """Maps to the review module's papers table.
    Used by the analysis module to read overleaf config and run analysis."""
    __tablename__ = "papers"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    lab_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("lab_management_labs.id"), nullable=False)
    overleaf_url: Mapped[str] = mapped_column(Text, nullable=False)
    overleaf_invite_url: Mapped[str] = mapped_column(Text, nullable=False, default="")
    main_tex_path: Mapped[str | None] = mapped_column(Text, nullable=True)
    local_path: Mapped[str | None] = mapped_column(Text, nullable=True)
    venue_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("venues.id"), nullable=True)
    title: Mapped[str] = mapped_column(Text, nullable=False, default="")
    status: Mapped[str] = mapped_column(String(50), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now)

    tag_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("paper_tags.id", ondelete="SET NULL"), nullable=True)
    paper_type: Mapped[str | None] = mapped_column(String(30), nullable=True)

    analysis_runs: Mapped[list[AnalysisRun]] = relationship("AnalysisRun", back_populates="paper")
    conversion_jobs: Mapped[list[ConversionJob]] = relationship("ConversionJob", back_populates="paper")
    venue: Mapped[Venue | None] = relationship("Venue", back_populates="papers")
    tag: Mapped[PaperTag | None] = relationship("PaperTag")


class PaperTag(Base):
    __tablename__ = "paper_tags"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    slug: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_system: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now)


class PaperTag(Base):
    __tablename__ = "paper_tags"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    slug: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_system: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now)


class AnalysisPaper(Base):
    """Slim output container for converted papers."""
    __tablename__ = "analysis_papers"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    lab_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("lab_management_labs.id"), nullable=False)
    venue_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("venues.id"), nullable=True)
    title: Mapped[str | None] = mapped_column(String(255), nullable=True)
    overleaf_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(50), nullable=False, default="pending")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now)


class AnalysisRun(Base):
    __tablename__ = "analysis_runs"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    paper_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("papers.id"), nullable=False)
    triggered_by: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    triggered_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    status: Mapped[str] = mapped_column(String(50), nullable=False, default="pending")
    stage: Mapped[str | None] = mapped_column(String(100), nullable=True)
    check_type: Mapped[str] = mapped_column(String(20), nullable=False, default="both")
    format_report: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    reference_report: Mapped[dict | None] = mapped_column(JSONB, nullable=True)

    paper: Mapped[ReviewPaper] = relationship("ReviewPaper", back_populates="analysis_runs")


class ConversionJob(Base):
    __tablename__ = "conversion_jobs"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    paper_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("papers.id"), nullable=False)
    output_paper_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("analysis_papers.id"), nullable=True)
    triggered_by: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    triggered_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    status: Mapped[str] = mapped_column(String(50), nullable=False, default="pending")
    output_mode: Mapped[str | None] = mapped_column(String(20), nullable=True)
    output_main_tex_path: Mapped[str | None] = mapped_column(Text, nullable=True)
    output_bundle_path: Mapped[str | None] = mapped_column(Text, nullable=True)
    output_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    output_tex: Mapped[str | None] = mapped_column(Text, nullable=True)
    result_json: Mapped[dict | None] = mapped_column(JSONB, nullable=True)

    paper: Mapped[ReviewPaper] = relationship("ReviewPaper", back_populates="conversion_jobs")
    output_paper: Mapped[AnalysisPaper | None] = relationship("AnalysisPaper")


class ReviewInvitation(Base):
    __tablename__ = "review_invitations"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    main_paper_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("main_papers.id"), nullable=False)
    reviewer_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    invited_by: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    deadline: Mapped[datetime] = mapped_column(Date, nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="pending")
    invited_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now)
    responded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    main_paper: Mapped[MainPaper] = relationship("MainPaper")
    requests: Mapped[list[ReviewerRequest]] = relationship("ReviewerRequest", back_populates="invitation")


class ReviewerRequest(Base):
    __tablename__ = "reviewer_requests"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    invitation_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("review_invitations.id"), nullable=False)
    type: Mapped[str] = mapped_column(String(20), nullable=False)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    requested_date: Mapped[datetime | None] = mapped_column(Date, nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="pending")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    invitation: Mapped[ReviewInvitation] = relationship("ReviewInvitation", back_populates="requests")


class UserNotification(Base):
    __tablename__ = "user_notifications"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    paper_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("papers.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now)
    read: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

from __future__ import annotations

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field
import uuid

from .models.enums import CitationOrdering, Severity, WordCountTarget


# ---------- Violation / report schemas (used by AnalysisRunOut) ----------

class ViolationSchema(BaseModel):
    rule_id: str
    severity: Severity
    message: str
    suggestion: str = ""
    location: str = ""
    start_line: Optional[int] = None
    end_line: Optional[int] = None

    @classmethod
    def from_violation(cls, v) -> "ViolationSchema":
        return cls(
            rule_id=v.rule_id,
            severity=v.severity,
            message=v.message,
            suggestion=v.suggestion,
            location=v.location,
            start_line=v.start_line,
            end_line=v.end_line,
        )


class RuleResultSchema(BaseModel):
    rule_id: str
    passed: bool
    violations: list[ViolationSchema]

    @classmethod
    def from_rule_result(cls, r) -> "RuleResultSchema":
        return cls(
            rule_id=r.rule_id,
            passed=r.passed,
            violations=[ViolationSchema.from_violation(v) for v in r.violations],
        )


class FormatReportSchema(BaseModel):
    is_compliant: bool
    summary: str
    total_rules_checked: int
    passed_rules_count: int
    failed_rules_count: int
    violations: list[ViolationSchema]
    rule_results: list[RuleResultSchema]

    @classmethod
    def from_report(cls, report) -> "FormatReportSchema":
        return cls(
            is_compliant=report.is_compliant,
            summary=report.summary,
            total_rules_checked=report.total_rules_checked,
            passed_rules_count=report.passed_rules_count,
            failed_rules_count=report.failed_rules_count,
            violations=[ViolationSchema.from_violation(v) for v in report.violations],
            rule_results=[RuleResultSchema.from_rule_result(r) for r in report.rule_results],
        )


class ReferenceReportSchema(BaseModel):
    is_compliant: bool
    summary: str
    total_rules_checked: int
    total_references_checked: int
    references_with_issues: int
    violations: list[ViolationSchema]
    rule_results: list[RuleResultSchema]

    @classmethod
    def from_report(cls, report) -> "ReferenceReportSchema":
        return cls(
            is_compliant=report.is_compliant,
            summary=report.summary,
            total_rules_checked=report.total_rules_checked,
            total_references_checked=report.total_references_checked,
            references_with_issues=report.references_with_issues,
            violations=[ViolationSchema.from_violation(v) for v in report.violations],
            rule_results=[RuleResultSchema.from_rule_result(r) for r in report.rule_results],
        )


# ---------- Analysis run summary (for list responses) ----------

class AnalysisRunSummary(BaseModel):
    id: int
    paper_id: uuid.UUID
    triggered_by: str
    triggered_at: datetime
    completed_at: Optional[datetime] = None
    status: str
    stage: Optional[str] = None
    check_type: Literal["format", "reference", "both"]
    violation_count: int


# ---------- Analysis trigger requests ----------

class RunCheckRequest(BaseModel):
    venue_id: int


class RunAnalysisRequest(RunCheckRequest):
    run_format_check: bool = True
    run_reference_check: bool = True


# ---------- Analysis run response ----------

class AnalysisRunOut(BaseModel):
    id: int
    paper_id: uuid.UUID
    triggered_by: str
    triggered_at: datetime
    completed_at: Optional[datetime] = None
    status: str
    stage: Optional[str] = None
    check_type: Literal["format", "reference", "both"]
    format_report: Optional[FormatReportSchema] = None
    reference_report: Optional[ReferenceReportSchema] = None


class PostedCommentsOut(BaseModel):
    run_id: int
    posted_count: int


# ---------- Paper schemas ----------

class AnalysisPaperCreateRequest(BaseModel):
    title: str
    lab_id: uuid.UUID
    venue_id: Optional[int] = None
    overleaf_url: str
    overleaf_invite_url: str
    main_tex_path: Optional[str] = None
    status: str = "WAITING_FOR_REVIEW"


class AnalysisPaperMainFileCandidatesRequest(BaseModel):
    overleaf_url: str
    overleaf_invite_url: str


class AnalysisPaperUpdateRequest(BaseModel):
    title: Optional[str] = None
    venue_id: Optional[int] = None
    overleaf_url: Optional[str] = None
    overleaf_invite_url: Optional[str] = None
    main_tex_path: Optional[str] = None
    status: Optional[str] = None
    paper_type: Optional[str] = None


class AnalysisPaperOut(BaseModel):
    id: uuid.UUID
    lab_id: uuid.UUID
    overleaf_url: str
    overleaf_invite_url: str
    venue_id: Optional[int] = None
    main_tex_path: Optional[str] = None
    title: str
    status: str
    paper_type: Optional[str] = None
    created_at: datetime
    tag: Optional[PaperTagOut] = None


# ---------- Recommendation ----------

class RecommendRequest(BaseModel):
    current_venue_id: Optional[int] = None


class TagRecommendationOut(BaseModel):
    tag_id: int
    tag_slug: str
    tag_name: str
    reason: str


class TypeRecommendationOut(BaseModel):
    paper_type: str
    reason: str


class VenueRecommendationItem(BaseModel):
    venue_id: Optional[int] = None
    name: str
    description: Optional[str] = None
    reason: str
    has_template: bool
    venue_url: Optional[str] = None
    template_url: Optional[str] = None


class PaperRecommendationsOut(BaseModel):
    tag: Optional[TagRecommendationOut] = None
    paper_type: Optional[TypeRecommendationOut] = None
    venues: list[VenueRecommendationItem] = []


# ---------- Paper parse ----------

class PaperParseOut(BaseModel):
    title: Optional[str] = None
    abstract: Optional[str] = None
    content_snippet: str
    section_names: list[str] = []
    page_count: Optional[int] = None
    word_count: Optional[int] = None
    abstract_word_count: Optional[int] = None
    issues: list[str] = []


# ---------- Spec input shapes ----------

class FormatSpecIn(BaseModel):
    required_document_class: Optional[str] = None
    required_class_options: Optional[list[str]] = None
    forbidden_class_options: Optional[list[str]] = None
    allowed_class_options: Optional[list[str]] = None
    required_packages: Optional[list[str]] = None
    forbidden_packages: Optional[list[str]] = None
    required_font_size_pt: Optional[int] = None
    required_column_count: Optional[int] = None
    required_paper_size: Optional[str] = None
    min_pages: int = 0
    max_pages: Optional[int] = None
    min_words: int = 0
    max_words: Optional[int] = None
    min_abstract_words: Optional[int] = None
    max_abstract_words: Optional[int] = None
    word_count_target: WordCountTarget = WordCountTarget.BODY
    include_references_in_word_count: bool = False
    include_appendices_in_word_count: bool = False
    include_footnotes_in_word_count: bool = True
    title_required: bool = True
    min_authors: int = 1
    required_sections: Optional[list[str]] = None
    section_order: Optional[list[str]] = None
    allow_geometry_override: bool = True
    allow_margin_setlength: bool = True
    allow_line_spacing_override: bool = True
    allow_negative_vspace: bool = True
    allow_fontsize_override: bool = True
    llm_inferred: Optional[list[str]] = None
    llm_notes: Optional[list[str]] = None


# ---------- Citation style schemas ----------

class CitationStyleCreateRequest(BaseModel):
    name: str
    slug: str
    bib_names: list[str] = []


class CitationStyleOut(BaseModel):
    id: int
    name: str
    slug: str
    bib_names: list[str] = []


class ReferenceSpecIn(BaseModel):
    citation_ordering: CitationOrdering = CitationOrdering.NONE
    verify_via_crossref: bool = False
    accepted_style_ids: list[int] = []
    accepted_bib_styles: list[str] = []
    description: Optional[str] = None


# ---------- Venue schemas ----------

class VenueCopyRequest(BaseModel):
    name: str
    slug: str


class VenueCustomRequest(BaseModel):
    name: str
    slug: str
    description: Optional[str] = None
    lab_id: Optional[str] = None
    format_spec: FormatSpecIn
    reference_spec: ReferenceSpecIn


class FormatSpecOut(FormatSpecIn):
    id: int
    source_template_id: Optional[int] = None
    created_at: datetime


class ReferenceSpecOut(BaseModel):
    id: int
    citation_ordering: CitationOrdering
    verify_via_crossref: bool
    description: Optional[str] = None
    accepted_styles: list[CitationStyleOut] = []
    accepted_bib_styles: list[str] = []
    created_at: datetime


class VenueOut(BaseModel):
    id: int
    name: str
    slug: str
    description: Optional[str] = None
    template_id: Optional[int] = None
    template_name: Optional[str] = None
    format_spec_id: Optional[int] = None
    reference_spec_id: Optional[int] = None
    document_class: Optional[str] = None
    detected_bib_style: Optional[str] = None
    paper_count: int = 0
    is_system: bool
    is_active: bool
    created_at: datetime


class VenueDetailOut(VenueOut):
    format_spec: Optional[FormatSpecOut] = None
    reference_spec: Optional[ReferenceSpecOut] = None


# ---------- Tag schemas ----------

class PaperTagOut(BaseModel):
    id: int
    name: str
    slug: str
    description: Optional[str] = None
    is_system: bool
    created_at: datetime


class PaperTagCreateRequest(BaseModel):
    name: str
    slug: str
    description: Optional[str] = None


class PaperTagAssignRequest(BaseModel):
    tag_id: Optional[int] = None


# ---------- Template schemas ----------

class TemplateCreateRequest(BaseModel):
    name: str
    slug: str
    git_url: str
    invite_url: Optional[str] = None
    is_system: bool = False


class TemplateRegisterRequest(BaseModel):
    """One-shot: accept invite + clone + extract in a single call."""
    name: str
    overleaf_input: str  # accepts overleaf.com/project/... or git.overleaf.com/... or raw hex ID
    invite_url: str
    is_system: bool = False
    lab_id: Optional[str] = None


class TemplateOut(BaseModel):
    id: int
    name: str
    slug: str
    git_url: str
    invite_url: Optional[str] = None
    main_file: Optional[str] = None
    spec_override: Optional[FormatSpecIn] = None
    detected_bib_style: Optional[str] = None
    detected_bib_style_confidence: Optional[float] = None
    accepted_bib_styles: list[str] = []
    unresolvable: list[str] = []
    status: str = "pending"
    is_system: bool
    created_by: Optional[str] = None
    last_synced_at: Optional[datetime] = None
    created_at: datetime


class TemplateRetryRequest(BaseModel):
    main_file: Optional[str] = None


class TemplateBibStylesRequest(BaseModel):
    accepted_bib_styles: list[str]


class TemplateCopyRequest(BaseModel):
    name: str
    main_file: Optional[str] = None
    lab_id: Optional[str] = None


class TemplateMultipleCandidatesError(BaseModel):
    detail: str
    candidates: list[str]


class TemplateExtractOut(TemplateOut):
    format_spec_draft: FormatSpecIn
    detected_bib_style: Optional[str] = None
    detected_bib_style_confidence: Optional[float] = None
    unresolvable: list[str] = []


class VenueFromTemplateConfirmRequest(BaseModel):
    template_id: int
    name: str
    slug: str
    description: Optional[str] = None
    lab_id: Optional[str] = None
    format_spec: FormatSpecIn
    reference_spec: ReferenceSpecIn


# ---------- Conversion schemas ----------

class AcceptInviteRequest(BaseModel):
    invite_url: str


class ConvertRequest(BaseModel):
    source_venue_id: int
    target_venue_id: int
    target_template_id: int
    output_mode: Literal["in_place", "new_project", "download_bundle"] = "download_bundle"
    generated_main_tex_path: Optional[str] = None


class AnonymizeRequest(BaseModel):
    venue_id: int
    output_mode: Literal["in_place", "new_project", "download_bundle"] = "download_bundle"
    generated_main_tex_path: Optional[str] = None


# ---------- Tags ----------

class PaperTagOut(BaseModel):
    id: int
    name: str
    slug: str
    description: Optional[str] = None
    is_system: bool = False


class CreateTagRequest(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    slug: Optional[str] = Field(default=None, max_length=100)
    description: Optional[str] = Field(default=None, max_length=500)


# ---------- Recommendation ----------

class RecommendRequest(BaseModel):
    current_venue_id: Optional[int] = None


class TagRecommendationOut(BaseModel):
    tag_id: int
    tag_slug: str
    tag_name: str
    reason: str


class TypeRecommendationOut(BaseModel):
    paper_type: str
    reason: str


class VenueRecommendationItem(BaseModel):
    venue_id: Optional[int] = None
    name: str
    description: Optional[str] = None
    reason: str
    has_template: bool
    venue_url: Optional[str] = None
    template_url: Optional[str] = None


class PaperRecommendationsOut(BaseModel):
    tag: Optional[TagRecommendationOut] = None
    paper_type: Optional[TypeRecommendationOut] = None
    venues: list[VenueRecommendationItem] = []


# ---------- Paper parse ----------

class PaperParseOut(BaseModel):
    title: Optional[str] = None
    abstract: Optional[str] = None
    content_snippet: str
    section_names: list[str] = []
    page_count: Optional[int] = None
    word_count: Optional[int] = None
    abstract_word_count: Optional[int] = None
    issues: list[str] = []


class ConversionJobOut(BaseModel):
    id: int
    paper_id: uuid.UUID
    output_paper_id: Optional[uuid.UUID] = None
    triggered_by: str
    triggered_at: datetime
    completed_at: Optional[datetime] = None
    status: str
    stage: Optional[str] = None
    output_mode: Optional[str] = None
    output_url: Optional[str] = None
    output_main_tex_path: Optional[str] = None
    output_bundle_path: Optional[str] = None
    output_tex: Optional[str] = None
    similarity_score: Optional[float] = None
    attempts: Optional[int] = None
    errors: list[str] = []
    warnings: list[str] = []

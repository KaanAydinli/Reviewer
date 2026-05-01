"""
Route-layer tests for paper_analysis API.
Services are mocked — no DB or external services needed.
"""
from __future__ import annotations

from datetime import datetime, timezone
from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.auth.dependencies import get_current_user
from app.auth.auth_model import User as AuthUser
from app.paper_analysis.routes import get_db
from fastapi import HTTPException

from app.paper_analysis.schemas import (
    AnalysisRunOut,
    AnalysisRunSummary,
    CitationStyleOut,
    FormatReportSchema,
    FormatSpecOut,
    ReferenceReportSchema,
    ReferenceSpecOut,
    TemplateOut,
    VenueDetailOut,
    VenueOut,
)
from app.paper_analysis.models.enums import CitationOrdering, WordCountTarget


# ---------- Fixtures ----------

_NOW = datetime(2026, 1, 1, tzinfo=timezone.utc)
_MOCK_DB = MagicMock()

# patch paths — patch at the call site (routes module)
_SVC = "app.paper_analysis.routes.{svc}.{fn}"


def _auth_user():
    return AuthUser(
        id="00000000-0000-0000-0000-000000000001",
        email="test@example.com",
        password_hash="x",
        created_at=_NOW,
    )


def _override_get_db():
    yield _MOCK_DB  # generator, not return — matches the real dependency shape


@pytest.fixture(autouse=True)
def override_deps():
    app.dependency_overrides[get_db] = _override_get_db
    app.dependency_overrides[get_current_user] = _auth_user
    yield
    app.dependency_overrides.clear()


@pytest.fixture
def client():
    return TestClient(app)


# ---------- Schema builders ----------

def _citation_style(id=1, name="IEEE", slug="ieee", bib_names=None):
    return CitationStyleOut(id=id, name=name, slug=slug, bib_names=bib_names or ["IEEEtran"])


def _format_spec_out(**kwargs):
    defaults = dict(
        id=1, source_template_id=None, created_at=_NOW,
        word_count_target=WordCountTarget.BODY,
        min_pages=0, min_words=0, min_authors=1,
        include_references_in_word_count=False,
        include_appendices_in_word_count=False,
        include_footnotes_in_word_count=True,
        title_required=True,
        allow_geometry_override=True, allow_margin_setlength=True,
        allow_line_spacing_override=True, allow_negative_vspace=True,
        allow_fontsize_override=True,
    )
    defaults.update(kwargs)
    return FormatSpecOut(**defaults)


def _reference_spec_out(**kwargs):
    defaults = dict(
        id=1, citation_ordering=CitationOrdering.NONE,
        verify_via_crossref=False, accepted_styles=[], created_at=_NOW,
    )
    defaults.update(kwargs)
    return ReferenceSpecOut(**defaults)


def _venue_out(id=1, **kwargs):
    defaults = dict(
        id=id, name="Test Venue", slug="test-venue",
        is_system=False, is_active=True, created_at=_NOW,
    )
    defaults.update(kwargs)
    return VenueOut(**defaults)


def _venue_detail_out(**kwargs):
    base = _venue_out(**{k: v for k, v in kwargs.items() if k in VenueOut.model_fields})
    return VenueDetailOut(
        **base.model_dump(),
        format_spec=_format_spec_out(),
        reference_spec=_reference_spec_out(),
    )


def _template_out(id=1, **kwargs):
    defaults = dict(
        id=id, name="IEEE Conf", slug="ieee-conf",
        git_url="https://git.overleaf.com/abc123",
        is_system=False, created_at=_NOW,
    )
    defaults.update(kwargs)
    return TemplateOut(**defaults)


# ---------- Citation style tests ----------

class TestCitationStyles:
    BASE = "/paper-analysis/citation-styles"
    SVC = "citation_style_service"

    def _patch(self, fn, **kwargs):
        return patch(_SVC.format(svc=self.SVC, fn=fn), **kwargs)

    def test_list_empty(self, client):
        with self._patch("get_all", return_value=[]):
            resp = client.get(self.BASE)
        assert resp.status_code == 200
        assert resp.json() == []

    def test_list_returns_styles(self, client):
        styles = [_citation_style(1, "IEEE", "ieee"), _citation_style(2, "APA", "apa", [])]
        with self._patch("get_all", return_value=styles):
            resp = client.get(self.BASE)
        assert resp.status_code == 200
        assert len(resp.json()) == 2

    def test_get_by_id(self, client):
        with self._patch("get_by_id", return_value=_citation_style()):
            resp = client.get(f"{self.BASE}/1")
        assert resp.status_code == 200
        assert resp.json()["slug"] == "ieee"

    def test_create(self, client):
        with self._patch("create", return_value=_citation_style()):
            resp = client.post(self.BASE, json={"name": "IEEE", "slug": "ieee", "bib_names": ["IEEEtran"]})
        assert resp.status_code == 201
        assert resp.json()["name"] == "IEEE"

    def test_create_bad_request(self, client):
        # missing required fields
        resp = client.post(self.BASE, json={})
        assert resp.status_code == 422


# ---------- Template tests ----------

class TestTemplates:
    BASE = "/paper-analysis/templates"
    SVC = "template_service"

    def _patch(self, fn, **kwargs):
        return patch(_SVC.format(svc=self.SVC, fn=fn), **kwargs)

    def test_list_empty(self, client):
        with self._patch("get_all", return_value=[]):
            resp = client.get(self.BASE)
        assert resp.status_code == 200
        assert resp.json() == []

    def test_list_returns_templates(self, client):
        templates = [_template_out(1), _template_out(2, name="ACM", slug="acm")]
        with self._patch("get_all", return_value=templates):
            resp = client.get(self.BASE)
        assert resp.status_code == 200
        assert len(resp.json()) == 2

    def test_create(self, client):
        with self._patch("create", return_value=_template_out()):
            resp = client.post(self.BASE, json={
                "name": "IEEE Conf", "slug": "ieee-conf",
                "git_url": "https://git.overleaf.com/abc123",
            })
        assert resp.status_code == 201
        assert resp.json()["slug"] == "ieee-conf"

    def test_create_bad_request_missing_git_url(self, client):
        resp = client.post(self.BASE, json={"name": "T", "slug": "t"})
        assert resp.status_code == 422


# ---------- Venue tests ----------

class TestVenues:
    BASE = "/paper-analysis/venues"
    SVC = "venue_service"

    def _patch(self, fn, **kwargs):
        return patch(_SVC.format(svc=self.SVC, fn=fn), **kwargs)

    def test_list_empty(self, client):
        with self._patch("get_all", return_value=[]):
            resp = client.get(self.BASE)
        assert resp.status_code == 200
        assert resp.json() == []

    def test_create_custom(self, client):
        with self._patch("create_custom", return_value=_venue_detail_out()):
            resp = client.post(self.BASE, json={
                "name": "Test Venue", "slug": "test-venue",
                "format_spec": {}, "reference_spec": {},
            })
        assert resp.status_code == 201
        assert resp.json()["slug"] == "test-venue"
        assert resp.json()["format_spec"] is not None

    def test_get_by_id(self, client):
        with self._patch("get_by_id", return_value=_venue_detail_out()):
            resp = client.get(f"{self.BASE}/1")
        assert resp.status_code == 200
        assert resp.json()["reference_spec"] is not None

    def test_create_from_template(self, client):
        with self._patch("create_from_template", return_value=_venue_detail_out()):
            resp = client.post(f"{self.BASE}/from-template", json={
                "template_id": 1,
                "name": "Test Venue", "slug": "test-venue",
                "format_spec": {}, "reference_spec": {},
            })
        assert resp.status_code == 201

    def test_update_format_spec(self, client):
        fs = _format_spec_out(max_pages=10)
        with self._patch("update_format_spec", return_value=fs):
            resp = client.put(f"{self.BASE}/1/format-spec", json={"max_pages": 10})
        assert resp.status_code == 200
        assert resp.json()["max_pages"] == 10

    def test_update_reference_spec(self, client):
        rs = _reference_spec_out(verify_via_crossref=True, citation_ordering=CitationOrdering.NUMBERED)
        with self._patch("update_reference_spec", return_value=rs):
            resp = client.put(f"{self.BASE}/1/reference-spec", json={
                "verify_via_crossref": True, "citation_ordering": "NUMBERED",
            })
        assert resp.status_code == 200
        assert resp.json()["citation_ordering"] == "NUMBERED"

    def test_create_custom_missing_specs(self, client):
        resp = client.post(self.BASE, json={"name": "V", "slug": "v"})
        assert resp.status_code == 422

    def test_get_venue_not_found(self, client):
        with self._patch("get_by_id", side_effect=HTTPException(status_code=404, detail="Venue not found")):
            resp = client.get(f"{self.BASE}/9999")
        assert resp.status_code == 404
        assert resp.json()["detail"] == "Venue not found"

    def test_update_format_spec_not_found(self, client):
        with self._patch("update_format_spec", side_effect=HTTPException(status_code=404, detail="Venue not found")):
            resp = client.put(f"{self.BASE}/9999/format-spec", json={})
        assert resp.status_code == 404


# ---------- Analysis run schema builders ----------

def _analysis_run_out(id=1, check_type="both", format_report=None, reference_report=None):
    return AnalysisRunOut(
        id=id,
        paper_id=1,
        triggered_by="00000000-0000-0000-0000-000000000001",
        triggered_at=_NOW,
        status="completed",
        check_type=check_type,
        format_report=format_report,
        reference_report=reference_report,
    )


def _analysis_run_summary(id=1, check_type="both", violation_count=0):
    return AnalysisRunSummary(
        id=id,
        paper_id=1,
        triggered_by="00000000-0000-0000-0000-000000000001",
        triggered_at=_NOW,
        status="completed",
        check_type=check_type,
        violation_count=violation_count,
    )


def _format_report():
    return FormatReportSchema(
        is_compliant=True,
        summary="All checks passed",
        total_rules_checked=5,
        passed_rules_count=5,
        failed_rules_count=0,
        violations=[],
        rule_results=[],
    )


def _reference_report():
    return ReferenceReportSchema(
        is_compliant=False,
        summary="1 reference issue found",
        total_rules_checked=3,
        total_references_checked=10,
        references_with_issues=1,
        violations=[],
        rule_results=[],
    )


# ---------- Analysis run tests ----------

class TestAnalysisRuns:
    PAPER_BASE = "/paper-analysis/papers/1/analysis"
    RUN_BASE = "/paper-analysis/analysis"
    SVC = "analysis_service"

    def _patch(self, fn, **kwargs):
        return patch(_SVC.format(svc=self.SVC, fn=fn), **kwargs)

    # -- Trigger endpoints --

    def test_run_analysis(self, client):
        run = _analysis_run_out(check_type="both")
        with self._patch("run_analysis", return_value=run):
            resp = client.post(f"{self.PAPER_BASE}/run", json={"venue_id": 1})
        assert resp.status_code == 201
        assert resp.json()["check_type"] == "both"
        assert resp.json()["status"] == "completed"

    def test_run_format_check_only(self, client):
        run = _analysis_run_out(check_type="format")
        with self._patch("run_format_check", return_value=run):
            resp = client.post(f"{self.PAPER_BASE}/run-format-check", json={"venue_id": 1})
        assert resp.status_code == 201
        assert resp.json()["check_type"] == "format"

    def test_run_reference_check_only(self, client):
        run = _analysis_run_out(check_type="reference")
        with self._patch("run_reference_check", return_value=run):
            resp = client.post(f"{self.PAPER_BASE}/run-reference-check", json={"venue_id": 1})
        assert resp.status_code == 201
        assert resp.json()["check_type"] == "reference"

    def test_run_missing_venue_id(self, client):
        resp = client.post(f"{self.PAPER_BASE}/run", json={})
        assert resp.status_code == 422

    def test_run_paper_not_found(self, client):
        with self._patch("run_analysis", side_effect=HTTPException(404, "Paper not found")):
            resp = client.post(f"{self.PAPER_BASE}/run", json={"venue_id": 1})
        assert resp.status_code == 404

    def test_run_venue_not_found(self, client):
        with self._patch("run_analysis", side_effect=HTTPException(404, "Venue not found")):
            resp = client.post(f"{self.PAPER_BASE}/run", json={"venue_id": 999})
        assert resp.status_code == 404

    # -- List / get endpoints --

    def test_list_runs_empty(self, client):
        with self._patch("get_all_for_paper", return_value=[]):
            resp = client.get(self.PAPER_BASE)
        assert resp.status_code == 200
        assert resp.json() == []

    def test_list_runs_returns_summaries(self, client):
        summaries = [
            _analysis_run_summary(1, "both", violation_count=3),
            _analysis_run_summary(2, "format", violation_count=0),
        ]
        with self._patch("get_all_for_paper", return_value=summaries):
            resp = client.get(self.PAPER_BASE)
        assert resp.status_code == 200
        data = resp.json()
        assert len(data) == 2
        assert data[0]["violation_count"] == 3
        assert data[1]["check_type"] == "format"

    def test_get_latest(self, client):
        run = _analysis_run_out()
        with self._patch("get_latest_for_paper", return_value=run):
            resp = client.get(f"{self.PAPER_BASE}/latest")
        assert resp.status_code == 200
        assert resp.json()["id"] == 1

    def test_get_latest_no_runs(self, client):
        with self._patch("get_latest_for_paper", side_effect=HTTPException(404, "No analysis runs found for this paper")):
            resp = client.get(f"{self.PAPER_BASE}/latest")
        assert resp.status_code == 404

    def test_get_by_id(self, client):
        run = _analysis_run_out(id=42)
        with self._patch("get_by_id", return_value=run):
            resp = client.get(f"{self.RUN_BASE}/42")
        assert resp.status_code == 200
        assert resp.json()["id"] == 42

    def test_get_by_id_not_found(self, client):
        with self._patch("get_by_id", side_effect=HTTPException(404, "Analysis run not found")):
            resp = client.get(f"{self.RUN_BASE}/9999")
        assert resp.status_code == 404

    # -- Report endpoints --

    def test_get_format_report(self, client):
        with self._patch("get_format_report", return_value=_format_report()):
            resp = client.get(f"{self.RUN_BASE}/1/format-report")
        assert resp.status_code == 200
        assert resp.json()["is_compliant"] is True
        assert resp.json()["total_rules_checked"] == 5

    def test_get_format_report_not_found(self, client):
        with self._patch("get_format_report", side_effect=HTTPException(404, "No format report for this run")):
            resp = client.get(f"{self.RUN_BASE}/1/format-report")
        assert resp.status_code == 404

    def test_get_reference_report(self, client):
        with self._patch("get_reference_report", return_value=_reference_report()):
            resp = client.get(f"{self.RUN_BASE}/1/reference-report")
        assert resp.status_code == 200
        assert resp.json()["is_compliant"] is False
        assert resp.json()["references_with_issues"] == 1

    def test_get_reference_report_not_found(self, client):
        with self._patch("get_reference_report", side_effect=HTTPException(404, "No reference report for this run")):
            resp = client.get(f"{self.RUN_BASE}/1/reference-report")
        assert resp.status_code == 404

    # -- Run with reports included --

    def test_run_includes_format_report(self, client):
        run = _analysis_run_out(check_type="format", format_report=_format_report())
        with self._patch("run_format_check", return_value=run):
            resp = client.post(f"{self.PAPER_BASE}/run-format-check", json={"venue_id": 1})
        assert resp.status_code == 201
        assert resp.json()["format_report"]["passed_rules_count"] == 5
        assert resp.json()["reference_report"] is None

    def test_run_includes_reference_report(self, client):
        run = _analysis_run_out(check_type="reference", reference_report=_reference_report())
        with self._patch("run_reference_check", return_value=run):
            resp = client.post(f"{self.PAPER_BASE}/run-reference-check", json={"venue_id": 1})
        assert resp.status_code == 201
        assert resp.json()["reference_report"]["total_references_checked"] == 10
        assert resp.json()["format_report"] is None

"""
Unit tests for LLMTemplateEnhancer and build_enhancement_prompt.

Covers:
  - build_enhancement_prompt  : context included, all JSON keys in schema, no pre-resolved values
  - _file_block               : correct header format
  - _collect_context          : main.tex, style files capped, readme included, other files skipped
  - _values_agree             : scalar and list comparison
  - _call_llm                 : valid JSON returned, retries on bad JSON, raises after max attempts
  - _apply_response           : structural agree/disagree, prose fields written, notes appended
  - enhance                   : wires _collect_context → _call_llm → _apply_response
"""
from __future__ import annotations

import json
from unittest.mock import MagicMock, patch

import pytest

from backend.app.paper_analysis.git_loader.git_project_loader import GitProjectLoader
from backend.app.paper_analysis.models.enums import ProjectFileType
from backend.app.paper_analysis.models.project import OverleafProject, ProjectFile
from backend.app.paper_analysis.models.specs import FormatSpec
from backend.app.paper_analysis.template_enhancer.constants import (
    ENHANCEMENT_MAX_ATTEMPTS,
    ENHANCEMENT_REQUIRED_KEYS,
    STYLE_FILE_CHAR_LIMIT,
)
from backend.app.paper_analysis.template_enhancer.enhancer_prompts import build_enhancement_prompt
from backend.app.paper_analysis.template_enhancer.llm_template_enhancer import LLMTemplateEnhancer
from backend.app.paper_analysis.template_enhancer.models import SpecDraft


# ------------------------------------------------------------------ helpers

def _make_spec(**kwargs) -> FormatSpec:
    defaults = dict(
        id="draft",
        style_id="test",
        required_document_class="article",
        required_class_options=["11pt", "twocolumn"],
        required_packages=["amsmath", "graphicx"],
        required_font_size_pt=11,
        required_column_count=2,
        required_paper_size="a4paper",
    )
    defaults.update(kwargs)
    return FormatSpec(**defaults)


def _make_draft(**kwargs) -> SpecDraft:
    spec = kwargs.pop("spec", _make_spec())
    unresolvable = kwargs.pop("unresolvable", [
        "max_pages", "max_words", "required_sections",
        "section_order", "forbidden_packages", "forbidden_class_options",
    ])
    return SpecDraft(spec=spec, unresolvable=unresolvable)


def _make_project(
    main_content: str = "\\documentclass{article}\n\\begin{document}\\end{document}",
    extra_files: list[ProjectFile] | None = None,
) -> OverleafProject:
    main = ProjectFile(name="main.tex", path="main.tex", content=main_content, type=ProjectFileType.MAIN_TEX)
    return OverleafProject(main_tex_file=main, project_files=extra_files or [])


def _make_style_file(name: str = "venue.sty", content: str = "style content") -> ProjectFile:
    return ProjectFile(name=name, path=name, content=content, type=ProjectFileType.STYLE)


def _make_md_file(name: str = "README.md", content: str = "readme content") -> ProjectFile:
    return ProjectFile(name=name, path=name, content=content, type=ProjectFileType.OTHER)


def _valid_response(**overrides) -> dict:
    base = {k: None for k in ENHANCEMENT_REQUIRED_KEYS}
    base["notes"] = []
    base.update(overrides)
    return base


def _mock_client(response: dict | None = None) -> MagicMock:
    client = MagicMock()
    client.max_output_tokens = 4096
    client.complete.return_value = json.dumps(response or _valid_response())
    return client


# ------------------------------------------------------------------ build_enhancement_prompt

def test_prompt_contains_context() -> None:
    context = "### FILE: main.tex ###\nsome latex"
    prompt = build_enhancement_prompt(context, _make_draft())
    assert context in prompt


def test_prompt_contains_all_required_json_keys() -> None:
    prompt = build_enhancement_prompt("ctx", _make_draft())
    for key in ENHANCEMENT_REQUIRED_KEYS:
        assert key in prompt


def test_prompt_does_not_expose_already_resolved_values() -> None:
    draft = _make_draft()
    prompt = build_enhancement_prompt("ctx", draft)
    # The resolved field values should not appear as pre-filled context
    assert "already resolved" not in prompt.lower()
    assert "required_document_class: article" not in prompt


def test_prompt_instructs_null_for_uncertain_fields() -> None:
    prompt = build_enhancement_prompt("ctx", _make_draft())
    assert "null" in prompt


def test_prompt_instructs_json_only_output() -> None:
    prompt = build_enhancement_prompt("ctx", _make_draft())
    assert "JSON" in prompt
    assert "prose" in prompt.lower()


# ------------------------------------------------------------------ _file_block

def test_file_block_format() -> None:
    block = LLMTemplateEnhancer._file_block("main.tex", "content here")
    assert block == "### FILE: main.tex ###\ncontent here"


def test_file_block_empty_content() -> None:
    block = LLMTemplateEnhancer._file_block("empty.sty", "")
    assert block == "### FILE: empty.sty ###\n"


# ------------------------------------------------------------------ _collect_context

def test_collect_context_includes_main_tex() -> None:
    project = _make_project(main_content="\\documentclass{article}")
    enhancer = LLMTemplateEnhancer(client=_mock_client())
    ctx = enhancer._collect_context(project)
    assert "### FILE: main.tex ###" in ctx
    assert "\\documentclass{article}" in ctx


def test_collect_context_includes_style_file() -> None:
    sty = _make_style_file(content="style stuff")
    project = _make_project(extra_files=[sty])
    enhancer = LLMTemplateEnhancer(client=_mock_client())
    ctx = enhancer._collect_context(project)
    assert "### FILE: venue.sty ###" in ctx
    assert "style stuff" in ctx


def test_collect_context_caps_style_file_at_limit() -> None:
    long_content = "x" * (STYLE_FILE_CHAR_LIMIT + 500)
    sty = _make_style_file(content=long_content)
    project = _make_project(extra_files=[sty])
    enhancer = LLMTemplateEnhancer(client=_mock_client())
    ctx = enhancer._collect_context(project)
    # Only the capped portion should appear
    assert "x" * STYLE_FILE_CHAR_LIMIT in ctx
    assert "x" * (STYLE_FILE_CHAR_LIMIT + 1) not in ctx


def test_collect_context_includes_readme() -> None:
    readme = _make_md_file(name="README.md", content="Page limit: 8 pages")
    project = _make_project(extra_files=[readme])
    enhancer = LLMTemplateEnhancer(client=_mock_client())
    ctx = enhancer._collect_context(project)
    assert "### FILE: README.md ###" in ctx
    assert "Page limit: 8 pages" in ctx


def test_collect_context_readme_case_insensitive() -> None:
    readme = _make_md_file(name="readme.md", content="venue info")
    project = _make_project(extra_files=[readme])
    enhancer = LLMTemplateEnhancer(client=_mock_client())
    ctx = enhancer._collect_context(project)
    assert "venue info" in ctx


def test_collect_context_skips_non_readme_md_files() -> None:
    other_md = _make_md_file(name="CONTRIBUTING.md", content="contribution guide")
    project = _make_project(extra_files=[other_md])
    enhancer = LLMTemplateEnhancer(client=_mock_client())
    ctx = enhancer._collect_context(project)
    assert "contribution guide" not in ctx


def test_collect_context_blocks_separated_by_double_newline() -> None:
    sty = _make_style_file(content="sty")
    project = _make_project(extra_files=[sty])
    enhancer = LLMTemplateEnhancer(client=_mock_client())
    ctx = enhancer._collect_context(project)
    assert "\n\n" in ctx


# ------------------------------------------------------------------ _values_agree

def test_values_agree_scalars_equal() -> None:
    assert LLMTemplateEnhancer._values_agree("required_document_class", "article", "article") is True


def test_values_agree_scalars_different() -> None:
    assert LLMTemplateEnhancer._values_agree("required_document_class", "article", "IEEEtran") is False


def test_values_agree_lists_same_elements() -> None:
    assert LLMTemplateEnhancer._values_agree("required_class_options", ["11pt", "twocolumn"], ["twocolumn", "11pt"]) is True


def test_values_agree_lists_different_elements() -> None:
    assert LLMTemplateEnhancer._values_agree("required_class_options", ["11pt"], ["12pt"]) is False


def test_values_agree_none_vs_none() -> None:
    assert LLMTemplateEnhancer._values_agree("required_document_class", None, None) is True


def test_values_agree_none_vs_value() -> None:
    assert LLMTemplateEnhancer._values_agree("required_document_class", None, "article") is False


# ------------------------------------------------------------------ _call_llm

def test_call_llm_returns_parsed_dict_on_valid_response() -> None:
    response = _valid_response(max_pages=8)
    client = _mock_client(response)
    enhancer = LLMTemplateEnhancer(client=client)
    result = enhancer._call_llm("context", _make_draft())
    assert result["max_pages"] == 8


def test_call_llm_retries_on_invalid_json() -> None:
    valid = json.dumps(_valid_response(max_pages=4))
    client = MagicMock()
    client.max_output_tokens = 4096
    client.complete.side_effect = ["not json at all", valid]
    enhancer = LLMTemplateEnhancer(client=client)
    result = enhancer._call_llm("context", _make_draft())
    assert result["max_pages"] == 4
    assert client.complete.call_count == 2


def test_call_llm_raises_after_max_attempts_on_bad_json() -> None:
    client = MagicMock()
    client.max_output_tokens = 4096
    client.complete.return_value = "definitely not json"
    enhancer = LLMTemplateEnhancer(client=client)
    with pytest.raises(ValueError, match="invalid JSON"):
        enhancer._call_llm("context", _make_draft())
    assert client.complete.call_count == ENHANCEMENT_MAX_ATTEMPTS


def test_call_llm_raises_on_missing_required_keys() -> None:
    incomplete = {"max_pages": 8}  # missing all other keys
    client = _mock_client(incomplete)
    enhancer = LLMTemplateEnhancer(client=client)
    with pytest.raises(ValueError):
        enhancer._call_llm("context", _make_draft())


def test_call_llm_uses_min_of_constant_and_client_limit() -> None:
    from backend.app.paper_analysis.template_enhancer.constants import ENHANCEMENT_MAX_OUTPUT_TOKENS
    client = _mock_client()
    client.max_output_tokens = ENHANCEMENT_MAX_OUTPUT_TOKENS - 100
    enhancer = LLMTemplateEnhancer(client=client)
    enhancer._call_llm("context", _make_draft())
    _, kwargs = client.complete.call_args
    assert kwargs["max_tokens"] == ENHANCEMENT_MAX_OUTPUT_TOKENS - 100


# ------------------------------------------------------------------ _apply_response

def test_apply_response_structural_agree_adds_confirmation_note() -> None:
    draft = _make_draft()
    response = _valid_response(required_document_class="article")  # agrees with spec
    enhancer = LLMTemplateEnhancer(client=_mock_client())
    result = enhancer._apply_response(draft, response)
    assert any("confirmed" in note and "required_document_class" in note for note in result.llm_notes)


def test_apply_response_structural_disagree_adds_discrepancy_note() -> None:
    draft = _make_draft()
    response = _valid_response(required_document_class="IEEEtran")  # disagrees — spec has "article"
    enhancer = LLMTemplateEnhancer(client=_mock_client())
    result = enhancer._apply_response(draft, response)
    assert any("DISCREPANCY" in note and "required_document_class" in note for note in result.llm_notes)


def test_apply_response_structural_disagree_does_not_change_spec() -> None:
    draft = _make_draft()
    response = _valid_response(required_document_class="IEEEtran")
    enhancer = LLMTemplateEnhancer(client=_mock_client())
    result = enhancer._apply_response(draft, response)
    assert result.spec.required_document_class == "article"


def test_apply_response_structural_null_skipped_silently() -> None:
    draft = _make_draft()
    response = _valid_response(required_document_class=None)
    enhancer = LLMTemplateEnhancer(client=_mock_client())
    result = enhancer._apply_response(draft, response)
    assert not any("required_document_class" in note for note in result.llm_notes)


def test_apply_response_structural_det_none_llm_value_writes_to_spec() -> None:
    # Deterministic extractor found nothing — LLM infers from class defaults
    spec = _make_spec(required_font_size_pt=None)
    draft = _make_draft(spec=spec)
    response = _valid_response(required_font_size_pt=10)
    enhancer = LLMTemplateEnhancer(client=_mock_client())
    result = enhancer._apply_response(draft, response)
    assert result.spec.required_font_size_pt == 10


def test_apply_response_structural_det_none_llm_value_added_to_llm_inferred() -> None:
    spec = _make_spec(required_font_size_pt=None)
    draft = _make_draft(spec=spec)
    response = _valid_response(required_font_size_pt=10)
    enhancer = LLMTemplateEnhancer(client=_mock_client())
    result = enhancer._apply_response(draft, response)
    assert "required_font_size_pt" in result.llm_inferred


def test_apply_response_structural_det_none_llm_value_adds_inferred_note() -> None:
    spec = _make_spec(required_column_count=None)
    draft = _make_draft(spec=spec)
    response = _valid_response(required_column_count=2)
    enhancer = LLMTemplateEnhancer(client=_mock_client())
    result = enhancer._apply_response(draft, response)
    assert any("inferred" in note and "required_column_count" in note for note in result.llm_notes)


def test_apply_response_prose_field_written_to_spec() -> None:
    draft = _make_draft()
    response = _valid_response(max_pages=8)
    enhancer = LLMTemplateEnhancer(client=_mock_client())
    result = enhancer._apply_response(draft, response)
    assert result.spec.max_pages == 8


def test_apply_response_prose_field_moved_to_llm_inferred() -> None:
    draft = _make_draft()
    response = _valid_response(max_pages=8)
    enhancer = LLMTemplateEnhancer(client=_mock_client())
    result = enhancer._apply_response(draft, response)
    assert "max_pages" in result.llm_inferred
    assert "max_pages" not in result.unresolvable


def test_apply_response_prose_field_null_stays_in_unresolvable() -> None:
    draft = _make_draft()
    response = _valid_response(max_pages=None)
    enhancer = LLMTemplateEnhancer(client=_mock_client())
    result = enhancer._apply_response(draft, response)
    assert "max_pages" in result.unresolvable
    assert "max_pages" not in result.llm_inferred


def test_apply_response_notes_appended_to_llm_notes() -> None:
    draft = _make_draft()
    response = _valid_response(notes=["main.tex line 5: page limit is 8"])
    enhancer = LLMTemplateEnhancer(client=_mock_client())
    result = enhancer._apply_response(draft, response)
    assert "main.tex line 5: page limit is 8" in result.llm_notes


def test_apply_response_multiple_prose_fields_all_written() -> None:
    draft = _make_draft()
    response = _valid_response(max_pages=8, max_words=5000, required_sections=["Abstract", "Introduction"])
    enhancer = LLMTemplateEnhancer(client=_mock_client())
    result = enhancer._apply_response(draft, response)
    assert result.spec.max_pages == 8
    assert result.spec.max_words == 5000
    assert result.spec.required_sections == ["Abstract", "Introduction"]


# ------------------------------------------------------------------ _merge_drafts

def _make_enhanced_draft(max_pages=None, font_size=None, column_count=None, doc_class="article") -> SpecDraft:
    spec = _make_spec(
        required_document_class=doc_class,
        required_font_size_pt=font_size,
        required_column_count=column_count,
        max_pages=max_pages,
    )
    draft = _make_draft(spec=spec)
    if max_pages is not None:
        draft.llm_inferred.append("max_pages")
        draft.unresolvable.remove("max_pages")
    if font_size is not None:
        draft.llm_inferred.append("required_font_size_pt")
    return draft


def test_merge_drafts_agreement_writes_field_to_spec() -> None:
    drafts = [
        ("a.tex", _make_enhanced_draft(max_pages=8)),
        ("b.tex", _make_enhanced_draft(max_pages=8)),
    ]
    enhancer = LLMTemplateEnhancer(client=_mock_client())
    merged = enhancer._merge_drafts(drafts, style_id="test")
    assert merged.spec.max_pages == 8


def test_merge_drafts_agreement_adds_field_to_llm_inferred() -> None:
    drafts = [
        ("a.tex", _make_enhanced_draft(max_pages=8)),
        ("b.tex", _make_enhanced_draft(max_pages=8)),
    ]
    enhancer = LLMTemplateEnhancer(client=_mock_client())
    merged = enhancer._merge_drafts(drafts, style_id="test")
    assert "max_pages" in merged.llm_inferred


def test_merge_drafts_disagreement_adds_discrepancy_note() -> None:
    drafts = [
        ("a.tex", _make_enhanced_draft(max_pages=8)),
        ("b.tex", _make_enhanced_draft(max_pages=10)),
    ]
    enhancer = LLMTemplateEnhancer(client=_mock_client())
    merged = enhancer._merge_drafts(drafts, style_id="test")
    assert any("MULTI-CANDIDATE DISAGREEMENT" in note and "max_pages" in note for note in merged.llm_notes)


def test_merge_drafts_disagreement_field_goes_to_unresolvable() -> None:
    drafts = [
        ("a.tex", _make_enhanced_draft(max_pages=8)),
        ("b.tex", _make_enhanced_draft(max_pages=10)),
    ]
    enhancer = LLMTemplateEnhancer(client=_mock_client())
    merged = enhancer._merge_drafts(drafts, style_id="test")
    assert "max_pages" in merged.unresolvable
    assert "max_pages" not in merged.llm_inferred


def test_merge_drafts_all_none_field_stays_unresolvable() -> None:
    drafts = [
        ("a.tex", _make_enhanced_draft(max_pages=None)),
        ("b.tex", _make_enhanced_draft(max_pages=None)),
    ]
    enhancer = LLMTemplateEnhancer(client=_mock_client())
    merged = enhancer._merge_drafts(drafts, style_id="test")
    assert "max_pages" in merged.unresolvable


def test_merge_drafts_aggregates_llm_notes_with_candidate_prefix() -> None:
    draft_a = _make_enhanced_draft()
    draft_a.llm_notes.append("note from a")
    draft_b = _make_enhanced_draft()
    draft_b.llm_notes.append("note from b")
    enhancer = LLMTemplateEnhancer(client=_mock_client())
    merged = enhancer._merge_drafts([("a.tex", draft_a), ("b.tex", draft_b)], style_id="test")
    assert any("[a.tex] note from a" in note for note in merged.llm_notes)
    assert any("[b.tex] note from b" in note for note in merged.llm_notes)


def test_merge_drafts_single_candidate_uses_its_values() -> None:
    drafts = [("a.tex", _make_enhanced_draft(max_pages=5))]
    enhancer = LLMTemplateEnhancer(client=_mock_client())
    merged = enhancer._merge_drafts(drafts, style_id="test")
    assert merged.spec.max_pages == 5


# ------------------------------------------------------------------ _enhance_multi_candidate

def test_enhance_multi_candidate_skips_failed_load_results() -> None:
    enhancer = LLMTemplateEnhancer(client=_mock_client(_valid_response(max_pages=8)))
    good_draft = _make_enhanced_draft(max_pages=8)

    with patch.object(GitProjectLoader, "load_all_for_candidates") as mock_load, \
         patch.object(enhancer, "enhance", return_value=good_draft):
        from backend.app.paper_analysis.models.enums import Severity
        from backend.app.paper_analysis.models.issues import Issue
        from backend.app.paper_analysis.models.project import ProjectLoadResult
        mock_load.return_value = [
            ("fail.tex", ProjectLoadResult(success=False, issues=[Issue(message="err", severity=Severity.ERROR)])),
            ("ok.tex", ProjectLoadResult(success=True, project=_make_project())),
        ]
        result = enhancer._enhance_multi_candidate("abc123", ["fail.tex", "ok.tex"], "test")
        assert result.spec.max_pages == 8


def test_enhance_multi_candidate_skips_llm_failures_and_notes_them() -> None:
    enhancer = LLMTemplateEnhancer(client=_mock_client())
    good_draft = _make_enhanced_draft(max_pages=8)

    with patch.object(GitProjectLoader, "load_all_for_candidates") as mock_load, \
         patch.object(enhancer, "enhance", side_effect=[ValueError("bad json"), good_draft]):
        from backend.app.paper_analysis.models.project import ProjectLoadResult
        mock_load.return_value = [
            ("bad.tex", ProjectLoadResult(success=True, project=_make_project())),
            ("ok.tex", ProjectLoadResult(success=True, project=_make_project())),
        ]
        result = enhancer._enhance_multi_candidate("abc123", ["bad.tex", "ok.tex"], "test")
        assert any("Skipped" in note for note in result.llm_notes)


def test_enhance_multi_candidate_raises_if_all_fail() -> None:
    enhancer = LLMTemplateEnhancer(client=_mock_client())
    with patch.object(GitProjectLoader, "load_all_for_candidates") as mock_load:
        from backend.app.paper_analysis.models.project import ProjectLoadResult
        from backend.app.paper_analysis.models.enums import Severity
        from backend.app.paper_analysis.models.issues import Issue
        mock_load.return_value = [
            ("a.tex", ProjectLoadResult(success=False, issues=[Issue(message="err", severity=Severity.ERROR)])),
        ]
        with pytest.raises(RuntimeError, match="All candidate"):
            enhancer._enhance_multi_candidate("abc123", ["a.tex"], "test")


def test_enhance_multi_candidate_truncation_noted_when_over_max() -> None:
    from backend.app.paper_analysis.template_enhancer.constants import MULTI_CANDIDATE_MAX, MULTI_CANDIDATE_SELECT
    enhancer = LLMTemplateEnhancer(client=_mock_client())
    good_draft = _make_enhanced_draft()
    candidates = [f"f{i}.tex" for i in range(MULTI_CANDIDATE_MAX + 1)]

    with patch.object(GitProjectLoader, "load_all_for_candidates") as mock_load, \
         patch.object(enhancer, "enhance", return_value=good_draft):
        from backend.app.paper_analysis.models.project import ProjectLoadResult
        mock_load.return_value = [
            (c, ProjectLoadResult(success=True, project=_make_project()))
            for c in candidates[:MULTI_CANDIDATE_SELECT]
        ]
        result = enhancer._enhance_multi_candidate("abc123", candidates, "test")
        assert any("WARNING" in note and "candidates" in note for note in result.llm_notes)
        # Only MULTI_CANDIDATE_SELECT candidates were passed to load_all_for_candidates
        actual_candidates = mock_load.call_args[0][1]
        assert len(actual_candidates) == MULTI_CANDIDATE_SELECT


# ------------------------------------------------------------------ enhance

def test_enhance_calls_collect_context_then_call_llm_then_apply_response() -> None:
    draft = _make_draft()
    project = _make_project()
    enhancer = LLMTemplateEnhancer(client=_mock_client(_valid_response(max_pages=8)))

    with patch.object(enhancer, "_collect_context", return_value="ctx") as mock_ctx, \
         patch.object(enhancer, "_call_llm", return_value=_valid_response(max_pages=8)) as mock_llm, \
         patch.object(enhancer, "_apply_response", return_value=draft) as mock_apply:
        enhancer.enhance(draft, project)
        mock_ctx.assert_called_once_with(project)
        mock_llm.assert_called_once_with("ctx", draft)
        mock_apply.assert_called_once()


def test_enhance_returns_updated_draft() -> None:
    draft = _make_draft()
    project = _make_project()
    response = _valid_response(max_pages=10)
    enhancer = LLMTemplateEnhancer(client=_mock_client(response))
    result = enhancer.enhance(draft, project)
    assert result.spec.max_pages == 10
    assert "max_pages" in result.llm_inferred

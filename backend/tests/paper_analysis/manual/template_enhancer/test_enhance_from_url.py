"""
Manual end-to-end tests for LLMTemplateEnhancer.

HOW TO ADD A TEMPLATE
---------------------
1. Add an entry to templates.json:
   {
     "name"     : "short_identifier",
     "url"      : "https://git.overleaf.com/<project_id>",
     "style_id" : "ieee_conference"
   }
   - name     : used for output file naming and test display
   - url      : any accepted Overleaf git URL or raw project ID
   - style_id : written into FormatSpec.style_id

2. Make sure OVERLEAF_BOT_EMAIL and OVERLEAF_BOT_TOKEN are set in your environment
   and the bot account has been invited to the template project.

3. Run:
   pytest backend/tests/paper_analysis/manual/ --manual -s -v

OUTPUTS
-------
For each template an output file is written to outputs/<name>/spec_draft.json
containing the full SpecDraft (spec fields, llm_inferred, unresolvable, llm_notes)
so you can inspect what the LLM extracted.

Run with --manual to enable. Tests are skipped in CI.
"""
from __future__ import annotations

import dataclasses
import json
from pathlib import Path

import pytest

from backend.app.paper_analysis.template_enhancer.llm_template_enhancer import LLMTemplateEnhancer

MANUAL_DIR = Path(__file__).parent
OUTPUTS_DIR = MANUAL_DIR / "outputs"


def _load_templates() -> list[dict]:
    config_file = MANUAL_DIR / "templates.json"
    if not config_file.exists():
        return []
    return json.loads(config_file.read_text())


def _write_output(name: str, draft_dict: dict) -> Path:
    out_dir = OUTPUTS_DIR / name
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / "spec_draft.json"
    out_path.write_text(json.dumps(draft_dict, indent=2, default=str))
    return out_path


def _draft_to_dict(draft) -> dict:
    return {
        "spec": dataclasses.asdict(draft.spec),
        "llm_inferred": draft.llm_inferred,
        "unresolvable": draft.unresolvable,
        "llm_notes": draft.llm_notes,
    }


# ------------------------------------------------------------------
# Test

_templates = _load_templates()


@pytest.mark.parametrize("template", _templates or [
    pytest.param(
        {"name": "<none>", "url": "", "style_id": ""},
        marks=pytest.mark.skip(reason="No templates configured in templates.json"),
    )
])
def test_enhance_from_url(template: dict) -> None:
    """
    End-to-end enhancement for a single Overleaf template URL.

    Clones the template, runs deterministic extraction, runs LLM enhancement,
    writes the full SpecDraft to outputs/<name>/spec_draft.json.

    Asserts:
      - No exception was raised
      - FormatSpec has a required_document_class (basic sanity)
      - At least one prose field was resolved (LLM did something useful)
    """
    name = template["name"]
    url = template["url"]
    style_id = template["style_id"]
    main_file = template.get("main_file")

    draft = LLMTemplateEnhancer().enhance_from_url(url, style_id=style_id, main_file=main_file)
    draft_dict = _draft_to_dict(draft)
    out_path = _write_output(name, draft_dict)

    print(f"\n--- {name} ---")
    print(f"  document_class   : {draft.spec.required_document_class}")
    print(f"  font_size_pt     : {draft.spec.required_font_size_pt}")
    print(f"  column_count     : {draft.spec.required_column_count}")
    print(f"  paper_size       : {draft.spec.required_paper_size}")
    print(f"  max_pages        : {draft.spec.max_pages}")
    print(f"  max_words        : {draft.spec.max_words}")
    print(f"  required_sections: {draft.spec.required_sections}")
    print(f"  forbidden_pkgs   : {draft.spec.forbidden_packages}")
    print(f"  llm_inferred     : {draft.llm_inferred}")
    print(f"  unresolvable     : {draft.unresolvable}")
    print(f"  llm_notes        : {len(draft.llm_notes)} note(s)")
    print(f"  output written   : {out_path}")

    assert draft.spec.required_document_class is not None, (
        "LLM or deterministic extractor should have found a document class."
    )
    assert len(draft.llm_inferred) > 0, (
        "LLM should have resolved at least one prose field. "
        f"All fields still unresolvable: {draft.unresolvable}"
    )

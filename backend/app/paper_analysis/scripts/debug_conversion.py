"""
Debug script: run a full paper conversion without the frontend.

Looks up the paper and template from the DB by their IDs, then
runs the full pipeline with verbose output at every stage.

Usage (from backend/):
    python -m app.paper_analysis.scripts.debug_conversion \
        --paper-id  <uuid>  \
        --template-id <int> \
        [--paper-main main.tex] \
        [--out /tmp/debug_conversion]
"""
from __future__ import annotations

import argparse
import re
import sys
import textwrap
import uuid
from pathlib import Path

from dotenv import load_dotenv

load_dotenv()

from app.paper_analysis.database.base import get_session_factory
from app.paper_analysis.database.models import ReviewPaper, Template
from app.paper_analysis.git_loader.git_project_loader import GitProjectLoader
from app.paper_analysis.llm_client import make_llm_client
from app.paper_analysis.models.enums import ProjectFileType, Severity
from app.paper_analysis.models.profiles import VenueProfile
from app.paper_analysis.models.project import OverleafProject, ProjectFile
from app.paper_analysis.models.specs import CitationStyle, FormatSpec, ReferenceSpec
from app.paper_analysis.paper_converter.constants import (
    CHUNKED_MODE_TOKEN_THRESHOLD,
    MODEL_CONTEXT_WINDOW,
    MODEL_MAX_OUTPUT_TOKENS_EXTENDED,
    OUTPUT_TOKEN_SAFETY_MARGIN,
)
from app.paper_analysis.paper_converter.llm_rewriter import LLMRewriter
from app.paper_analysis.paper_converter.models import ConversionAttempt
from app.paper_analysis.paper_converter.prompts import build_conversion_prompt
from app.paper_analysis.paper_converter.similarity_checker import SimilarityChecker
from app.paper_analysis.format_checker.format_checker import FormatChecker
from app.paper_analysis.reference_checker.reference_checker import ReferenceChecker
from app.paper_analysis.parser.paper_parser import PaperParser


def _sep(label: str) -> None:
    print(f"\n{'='*70}")
    print(f"  {label}")
    print(f"{'='*70}\n")


def _dummy_venue() -> VenueProfile:
    return VenueProfile(
        id="debug",
        format_spec=FormatSpec(id="debug", style_id="debug"),
        reference_spec=ReferenceSpec(id="debug"),
    )


def _load_git_project(git_url: str, main_file: str | None, label: str):
    _sep(f"Loading {label}: {git_url}")
    project_id = GitProjectLoader.extract_project_id(git_url)
    if not project_id:
        print(f"[ERROR] Cannot extract project ID from URL: {git_url}")
        sys.exit(1)
    print(f"  project_id = {project_id}")
    result = GitProjectLoader().load(project_id, main_file=main_file or None)
    for issue in result.issues:
        print(f"  [ISSUE] {issue.message}")
    if not result.project:
        print("[ERROR] Project load returned no project object")
        sys.exit(1)
    project = result.project
    main = project.main_tex_file
    print(f"  main file  = {main.path if main else 'NOT FOUND'}")
    print(f"  files      = {[f.path for f in project.project_files]}")
    return project


def run_debug(
    paper_id: uuid.UUID,
    template_id: int,
    paper_main_override: str | None,
    out_dir: Path,
) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)

    # ── 0. DB lookup ─────────────────────────────────────────────────────
    _sep("Looking up DB records")
    factory = get_session_factory()
    db = factory()
    try:
        paper = db.get(ReviewPaper, paper_id)
        if not paper:
            print(f"[ERROR] No paper found with id={paper_id}")
            sys.exit(1)
        template = db.get(Template, template_id)
        if not template:
            print(f"[ERROR] No template found with id={template_id}")
            sys.exit(1)
        paper_git_url = paper.overleaf_url
        paper_main = paper_main_override or paper.main_tex_path
        template_git_url = template.git_url
        template_local_path = template.local_path
        print(f"  paper.overleaf_url    = {paper_git_url}")
        print(f"  paper.main_tex_path   = {paper.main_tex_path}")
        print(f"  template.git_url      = {template_git_url}")
        print(f"  template.local_path   = {template_local_path}")
    finally:
        db.close()

    client = make_llm_client()
    venue = _dummy_venue()

    # ── 1. Load template ─────────────────────────────────────────────────
    template_project = _load_git_project(template_git_url, None, "template")
    template_tex = template_project.main_tex_file.content if template_project.main_tex_file else ""
    if not template_tex:
        print("[ERROR] Template main .tex is empty")
        sys.exit(1)
    (out_dir / "template.tex").write_text(template_tex)
    print(f"  template chars = {len(template_tex)}")

    # ── 2. Load & parse paper ────────────────────────────────────────────
    paper_project = _load_git_project(paper_git_url, paper_main, "paper")
    _sep("Parsing paper")
    parse_result = PaperParser().parse(str(paper_id), paper_project, venue)
    combined_tex = parse_result.combined_tex
    (out_dir / "combined_source.tex").write_text(combined_tex)
    print(f"  combined_tex chars = {len(combined_tex)}")
    print(f"  parse issues       = {[i.message for i in parse_result.issues]}")

    # ── 3. Token analysis ────────────────────────────────────────────────
    _sep("Token analysis")
    source_tokens = client.count_tokens(combined_tex)
    print(f"  source tokens            = {source_tokens}")
    print(f"  chunking threshold       = {CHUNKED_MODE_TOKEN_THRESHOLD}")
    print(f"  will chunk?              = {source_tokens > CHUNKED_MODE_TOKEN_THRESHOLD}")

    prompt = build_conversion_prompt(combined_tex, template_tex, [])
    prompt_tokens = client.count_tokens(prompt)
    available = MODEL_CONTEXT_WINDOW - prompt_tokens - OUTPUT_TOKEN_SAFETY_MARGIN
    capped = min(source_tokens + OUTPUT_TOKEN_SAFETY_MARGIN, MODEL_MAX_OUTPUT_TOKENS_EXTENDED)
    max_tokens = min(available, capped)
    print(f"  full prompt tokens       = {prompt_tokens}")
    print(f"  available output tokens  = {available}")
    print(f"  capped output tokens     = {capped}")
    print(f"  max_tokens for API call  = {max_tokens}")

    # ── 4. Raw LLM call ──────────────────────────────────────────────────
    _sep("Raw LLM call (attempt 1 — no retry context)")
    print("  Calling Claude... this may take a while for large papers.")
    raw_response = client.complete(prompt, max_tokens=max_tokens)
    (out_dir / "raw_llm_response.txt").write_text(raw_response)
    print(f"  raw response chars       = {len(raw_response)}")
    print(f"  raw response tokens est. = ~{len(raw_response)//4}")
    print()
    print("  >>> First 600 chars of raw response:")
    print(textwrap.indent(raw_response[:600], "    "))
    print()
    print("  >>> Last 300 chars of raw response:")
    print(textwrap.indent(raw_response[-300:], "    "))

    # ── 5. Fence extraction ───────────────────────────────────────────────
    _sep("Fence extraction check")
    fence_match = re.search(r"```latex\s*(.*?)\s*```", raw_response, re.DOTALL)
    if not fence_match:
        print("[FAIL] No ```latex ... ``` fence found!")
        print(f"  Full raw response saved to: {out_dir / 'raw_llm_response.txt'}")
        # Check if there's a partial fence
        if "```latex" in raw_response and "```" not in raw_response[raw_response.index("```latex") + 8:]:
            print("[WARN] Opening fence found but NO closing ```. Output was likely truncated.")
        elif "```latex" not in raw_response:
            print("[WARN] No opening ```latex fence at all — LLM ignored formatting instructions.")
    else:
        extracted = fence_match.group(1).strip()
        (out_dir / "extracted_attempt_1.tex").write_text(extracted)
        print(f"  [OK] Fence found. Extracted chars = {len(extracted)}")
        if not extracted:
            print("[FAIL] Fence content is empty!")
        else:
            print("  Preview (first 400 chars):")
            print(textwrap.indent(extracted[:400], "    "))

    # ── 6. Full retry pipeline ────────────────────────────────────────────
    _sep("Full PaperConverter retry pipeline (up to 3 attempts)")
    rewriter = LLMRewriter(client=client)
    format_checker = FormatChecker()
    reference_checker = ReferenceChecker()
    similarity_checker = SimilarityChecker()
    attempts: list[ConversionAttempt] = []

    for attempt_num in range(1, 4):
        print(f"\n  ── Attempt {attempt_num} ──────────────────────────────────")
        try:
            converted_tex = rewriter.rewrite(combined_tex, template_tex, list(attempts))
        except RuntimeError as exc:
            print(f"  [REWRITE ERROR] {exc}")
            (out_dir / f"attempt_{attempt_num}_error.txt").write_text(str(exc))
            break

        (out_dir / f"attempt_{attempt_num}_converted.tex").write_text(converted_tex)
        print(f"  converted chars  = {len(converted_tex)}")

        main_file = ProjectFile(
            name="main.tex", path="main.tex", content=converted_tex,
            type=ProjectFileType.MAIN_TEX,
        )
        temp_project = OverleafProject(main_tex_file=main_file, name="converted")
        converted_parse = PaperParser().parse("converted", temp_project, venue)

        format_report = format_checker.run_check(converted_parse.paper, venue, temp_project)
        reference_report = reference_checker.run_check(converted_parse.paper, venue)
        similarity_score = similarity_checker.check(parse_result.paper, converted_tex)

        format_errors   = [v for v in format_report.violations if v.severity == Severity.ERROR]
        format_warnings = [v for v in format_report.violations if v.severity == Severity.WARNING]
        ref_errors      = [v for v in reference_report.violations if v.severity == Severity.ERROR]
        ref_warnings    = [v for v in reference_report.violations if v.severity == Severity.WARNING]

        print(f"  similarity score = {similarity_score:.3f}")
        print(f"  format errors    = {len(format_errors)}")
        for v in format_errors:
            print(f"    [ERR]  {v.message}")
        print(f"  format warnings  = {len(format_warnings)}")
        for v in format_warnings:
            print(f"    [WARN] {v.message}")
        print(f"  ref errors       = {len(ref_errors)}")
        for v in ref_errors:
            print(f"    [ERR]  {v.message}")
        print(f"  ref warnings     = {len(ref_warnings)}")
        for v in ref_warnings:
            print(f"    [WARN] {v.message}")

        error_parts = []
        if format_errors:
            error_parts.append("FORMAT VIOLATIONS:\n" + "\n".join(f"  - {v.message}" for v in format_errors))
        if ref_errors:
            error_parts.append("REFERENCE VIOLATIONS:\n" + "\n".join(f"  - {v.message}" for v in ref_errors))
        error_str = "\n\n".join(error_parts)

        if not error_str:
            print(f"\n  [SUCCESS] Attempt {attempt_num} passed all checks!")
            (out_dir / "final_converted.tex").write_text(converted_tex)
            print(f"  Final output: {out_dir / 'final_converted.tex'}")
            break

        attempts.append(ConversionAttempt(
            attempt_number=attempt_num,
            output_tex=converted_tex,
            error=error_str,
        ))
        print(f"\n  Errors fed back to LLM for attempt {attempt_num + 1}...")
    else:
        print("\n  [FAIL] All 3 attempts exhausted without passing checks.")

    _sep(f"Done — all outputs in: {out_dir}")
    for f in sorted(out_dir.iterdir()):
        print(f"  {f.name:45s} {f.stat().st_size:>8} bytes")


def main() -> None:
    parser = argparse.ArgumentParser(description="Debug paper conversion pipeline")
    parser.add_argument("--paper-id", required=True, help="UUID of paper in DB")
    parser.add_argument("--template-id", required=True, type=int, help="Integer ID of template in DB")
    parser.add_argument("--paper-main", default=None, help="Override main .tex path")
    parser.add_argument("--out", default="/tmp/debug_conversion", help="Output directory")
    args = parser.parse_args()

    run_debug(
        paper_id=uuid.UUID(args.paper_id),
        template_id=args.template_id,
        paper_main_override=args.paper_main,
        out_dir=Path(args.out),
    )


if __name__ == "__main__":
    main()

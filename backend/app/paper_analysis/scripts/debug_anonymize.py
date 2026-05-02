"""
Debug script: run a full paper anonymization without the frontend.

Looks up the paper from the DB by its ID and venue_id, then runs the
full anonymize pipeline with verbose output at every stage.

Usage (from backend/):
    python -m app.paper_analysis.scripts.debug_anonymize \
        --paper-id  <uuid>  \
        --venue-id  <int>   \
        [--paper-main main.tex] \
        [--out /tmp/debug_anonymize]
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
from app.paper_analysis.database.models import ReviewPaper, Venue
from app.paper_analysis.git_loader.git_project_loader import GitProjectLoader
from app.paper_analysis.llm_client import make_llm_client
from app.paper_analysis.models.enums import Severity
from app.paper_analysis.models.profiles import VenueProfile
from app.paper_analysis.models.specs import FormatSpec, ReferenceSpec
from app.paper_analysis.paper_converter.llm_rewriter import LLMRewriter
from app.paper_analysis.paper_converter.models import ConversionAttempt
from app.paper_analysis.paper_converter.prompts import build_anonymization_prompt
from app.paper_analysis.paper_converter.similarity_checker import SimilarityChecker
from app.paper_analysis.format_checker.format_checker import FormatChecker
from app.paper_analysis.reference_checker.reference_checker import ReferenceChecker
from app.paper_analysis.parser.paper_parser import PaperParser
from app.paper_analysis.services.analysis_service import _build_venue_profile
from app.paper_analysis.services.template_service import _accept_invite_via_ai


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


def run_debug(
    paper_id: uuid.UUID,
    venue_id: int | None,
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
        paper_git_url = paper.overleaf_url
        paper_invite_url = paper.overleaf_invite_url
        paper_main = paper_main_override or paper.main_tex_path
        print(f"  paper.overleaf_url    = {paper_git_url}")
        print(f"  paper.overleaf_invite = {paper_invite_url or '(none)'}")
        print(f"  paper.main_tex_path   = {paper_main or '(auto-detect)'}")

        if venue_id is not None:
            venue = db.get(Venue, venue_id)
            if not venue:
                print(f"[ERROR] No venue found with id={venue_id}")
                sys.exit(1)
            venue_profile = _build_venue_profile(venue)
            print(f"  venue.name            = {venue.name}")
        else:
            venue_profile = _dummy_venue()
            print(f"  venue                 = (dummy — no venue_id given)")
    finally:
        db.close()

    # ── 1. Accept invite ──────────────────────────────────────────────────
    _sep("Accepting Overleaf invite")
    if paper_invite_url:
        _accept_invite_via_ai(paper_invite_url)
        print("  Done (or already accepted)")
    else:
        print("  SKIP: no invite URL on this paper")

    # ── 2. Load & parse paper ────────────────────────────────────────────
    _sep(f"Loading paper: {paper_git_url}")
    project_id = GitProjectLoader.extract_project_id(paper_git_url)
    if not project_id:
        print(f"[ERROR] Cannot extract project ID from URL: {paper_git_url}")
        sys.exit(1)
    print(f"  project_id = {project_id}")
    load_result = GitProjectLoader().load(project_id, main_file=paper_main or None, tex_only=True)
    for issue in load_result.issues:
        print(f"  [ISSUE] {issue.message}")
    if not load_result.project:
        print("[ERROR] Project load returned no project object")
        sys.exit(1)
    project = load_result.project
    main = project.main_tex_file
    print(f"  main file  = {main.path if main else 'NOT FOUND'}")
    print(f"  files      = {[f.path for f in project.project_files]}")

    _sep("Parsing paper")
    parse_result = PaperParser().parse(str(paper_id), project, venue_profile)
    combined_tex = parse_result.combined_tex
    (out_dir / "combined_source.tex").write_text(combined_tex)
    print(f"  combined_tex chars = {len(combined_tex)}")
    print(f"  parse issues       = {[i.message for i in parse_result.issues]}")

    # ── 3. Token analysis ────────────────────────────────────────────────
    _sep("Token analysis")
    client = make_llm_client()
    source_tokens = client.count_tokens(combined_tex)
    print(f"  source tokens = {source_tokens}")

    try:
        prompt = build_anonymization_prompt(combined_tex, [])
        prompt_tokens = client.count_tokens(prompt)
        print(f"  prompt tokens = {prompt_tokens}")
    except Exception as exc:
        print(f"  [WARN] Could not build prompt for token count: {exc}")

    # ── 4. Raw LLM call ──────────────────────────────────────────────────
    _sep("Raw LLM anonymize call (attempt 1 — no retry context)")
    print("  Calling Claude... this may take a while for large papers.")
    rewriter = LLMRewriter(client=client)
    try:
        raw_anonymized = rewriter.anonymize(combined_tex, [])
    except RuntimeError as exc:
        print(f"[ERROR] LLM call failed: {exc}")
        sys.exit(1)

    (out_dir / "raw_anonymized.tex").write_text(raw_anonymized)
    print(f"  anonymized chars = {len(raw_anonymized)}")
    print()
    print("  >>> First 600 chars:")
    print(textwrap.indent(raw_anonymized[:600], "    "))
    print()
    print("  >>> Last 300 chars:")
    print(textwrap.indent(raw_anonymized[-300:], "    "))

    # ── 5. Full retry pipeline ────────────────────────────────────────────
    _sep("Full PaperConverter anonymize pipeline (up to 3 attempts)")
    format_checker = FormatChecker()
    reference_checker = ReferenceChecker()
    similarity_checker = SimilarityChecker()
    attempts: list[ConversionAttempt] = []

    for attempt_num in range(1, 4):
        print(f"\n  ── Attempt {attempt_num} ──────────────────────────────────")
        try:
            anonymized_tex = rewriter.anonymize(combined_tex, list(attempts))
        except RuntimeError as exc:
            print(f"  [REWRITE ERROR] {exc}")
            (out_dir / f"attempt_{attempt_num}_error.txt").write_text(str(exc))
            break

        (out_dir / f"attempt_{attempt_num}_anonymized.tex").write_text(anonymized_tex)
        print(f"  anonymized chars = {len(anonymized_tex)}")

        from app.paper_analysis.models.project import OverleafProject, ProjectFile
        from app.paper_analysis.models.enums import ProjectFileType
        main_file = ProjectFile(
            name="main.tex", path="main.tex", content=anonymized_tex,
            type=ProjectFileType.MAIN_TEX,
        )
        temp_project = OverleafProject(main_tex_file=main_file, name="anonymized")
        anon_parse = PaperParser().parse("anonymized", temp_project, venue_profile)

        format_report = format_checker.run_check(anon_parse.paper, venue_profile, temp_project)
        reference_report = reference_checker.run_check(anon_parse.paper, venue_profile)
        similarity_score = similarity_checker.check(parse_result.paper, anonymized_tex)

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
            (out_dir / "final_anonymized.tex").write_text(anonymized_tex)
            print(f"  Final output: {out_dir / 'final_anonymized.tex'}")
            break

        attempts.append(ConversionAttempt(
            attempt_number=attempt_num,
            output_tex=anonymized_tex,
            error=error_str,
        ))
        print(f"\n  Errors fed back to LLM for attempt {attempt_num + 1}...")
    else:
        print("\n  [FAIL] All 3 attempts exhausted without passing checks.")

    _sep(f"Done — all outputs in: {out_dir}")
    for f in sorted(out_dir.iterdir()):
        print(f"  {f.name:45s} {f.stat().st_size:>8} bytes")


def main() -> None:
    parser = argparse.ArgumentParser(description="Debug paper anonymization pipeline")
    parser.add_argument("--paper-id", required=True, help="UUID of paper in DB")
    parser.add_argument("--venue-id", type=int, default=None, help="Integer ID of venue in DB (optional, uses dummy if omitted)")
    parser.add_argument("--paper-main", default=None, help="Override main .tex path")
    parser.add_argument("--out", default="/tmp/debug_anonymize", help="Output directory")
    args = parser.parse_args()

    run_debug(
        paper_id=uuid.UUID(args.paper_id),
        venue_id=args.venue_id,
        paper_main_override=args.paper_main,
        out_dir=Path(args.out),
    )


if __name__ == "__main__":
    main()

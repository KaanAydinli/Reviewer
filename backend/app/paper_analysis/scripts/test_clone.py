"""
Manual test: time each step of the paper clone pipeline for a given paper ID.

Usage (from backend/):
    python -m app.paper_analysis.scripts.test_clone --paper-id <uuid>
"""
from __future__ import annotations

import argparse
import time
import uuid

from dotenv import load_dotenv
load_dotenv()

from app.paper_analysis.database.base import get_session_factory
from app.paper_analysis.database.models import ReviewPaper


def _ts() -> float:
    return time.perf_counter()


def _elapsed(start: float) -> str:
    return f"{time.perf_counter() - start:.2f}s"


def run(paper_id: uuid.UUID | None, overleaf_url_arg: str | None) -> None:
    # ── DB lookup or direct URL ───────────────────────────────────────────
    t0 = _ts()
    if paper_id is not None:
        print(f"[1] Looking up paper {paper_id} in DB...")
        factory = get_session_factory()
        db = factory()
        try:
            paper = db.get(ReviewPaper, paper_id)
            if not paper:
                print(f"    ERROR: no paper found with id={paper_id}")
                return
            overleaf_url = paper.overleaf_url
            invite_url = paper.overleaf_invite_url
            main_tex = paper.main_tex_path
        finally:
            db.close()
    else:
        print(f"[1] Using direct URL (no DB lookup)...")
        overleaf_url = overleaf_url_arg
        invite_url = None
        main_tex = None
    print(f"    overleaf_url    = {overleaf_url}")
    print(f"    invite_url      = {invite_url or '(none)'}")
    print(f"    main_tex_path   = {main_tex or '(auto-detect)'}")
    print(f"    done in {_elapsed(t0)}\n")

    # ── Accept invite ─────────────────────────────────────────────────────
    t1 = _ts()
    print(f"[2] Accepting Overleaf invite via AI service...")
    if not invite_url:
        print("    SKIP: no invite URL")
    else:
        try:
            import os, httpx
            ai_url = os.getenv("AI_SERVICE_URL", "http://localhost:2500")
            secret = os.getenv("PLAYWRIGHT_HANDSHAKE_SECRET", "").strip()
            header_name = os.getenv("PLAYWRIGHT_HANDSHAKE_HEADER", "x-playwright-handshake")
            if not secret:
                print("    SKIP: PLAYWRIGHT_HANDSHAKE_SECRET not set")
            else:
                resp = httpx.post(
                    f"{ai_url}/api/project/accept-invite",
                    json={"projectUrl": invite_url},
                    headers={header_name: secret},
                    timeout=60.0,
                )
                print(f"    status = {resp.status_code}")
                if resp.status_code != 200:
                    print(f"    body   = {resp.text[:300]}")
        except Exception as exc:
            print(f"    ERROR: {exc}")
    print(f"    done in {_elapsed(t1)}\n")

    # ── Network reachability ──────────────────────────────────────────────
    t1b = _ts()
    print(f"[2b] Checking TCP reachability of git.overleaf.com:443...")
    import socket
    try:
        sock = socket.create_connection(("git.overleaf.com", 443), timeout=10)
        sock.close()
        print(f"    OK — connected in {_elapsed(t1b)}")
    except socket.timeout:
        print(f"    TIMEOUT — cannot reach git.overleaf.com:443 from this machine")
    except OSError as exc:
        print(f"    ERROR — {exc}")
    print()

    # ── Credential check via git ls-remote (fast, no disk write) ─────────
    t2 = _ts()
    print(f"[3] Testing git credentials with ls-remote (10s timeout)...")
    import subprocess, os as _os
    token = _os.getenv("OVERLEAF_BOT_GIT_TOKEN", "").strip()
    email = _os.getenv("OVERLEAF_BOT_EMAIL", "").strip()
    project_id_raw = overleaf_url.rstrip("/").split("/")[-1]
    authenticated_url = f"https://git:{token}@git.overleaf.com/{project_id_raw}"
    print(f"    email      = {email or '(not set)'}")
    print(f"    token set? = {'yes' if token else 'NO — OVERLEAF_BOT_GIT_TOKEN is missing'}")
    print(f"    git url    = https://git:***@git.overleaf.com/{project_id_raw}")
    env = _os.environ.copy()
    env["GIT_TERMINAL_PROMPT"] = "0"
    try:
        r = subprocess.run(
            ["git", "-c", "credential.helper=", "ls-remote", authenticated_url, "HEAD"],
            capture_output=True, text=True, timeout=10, env=env,
        )
        print(f"    exit code  = {r.returncode}")
        if r.stdout.strip():
            print(f"    stdout     = {r.stdout.strip()[:200]}")
        if r.stderr.strip():
            print(f"    stderr     = {r.stderr.strip()[:300]}")
        if r.returncode == 0:
            print(f"    CREDENTIALS OK")
        else:
            print(f"    CREDENTIALS FAILED")
    except subprocess.TimeoutExpired:
        print(f"    TIMEOUT after 10s — git hung during auth handshake")
    except Exception as exc:
        print(f"    ERROR: {exc}")
    print(f"    done in {_elapsed(t2)}\n")

    # ── Git clone ─────────────────────────────────────────────────────────
    t3 = _ts()
    print(f"[4] Git cloning paper project...")
    try:
        from app.paper_analysis.git_loader.git_project_loader import GitProjectLoader
        project_id = GitProjectLoader.extract_project_id(overleaf_url)
        print(f"    project_id = {project_id}")
        result = GitProjectLoader().load(project_id, main_file=main_tex or None)
        if not result.success:
            for issue in result.issues:
                print(f"    ERROR: {issue.message}")
        else:
            project = result.project
            print(f"    main file  = {project.main_tex_file.path if project.main_tex_file else 'NOT FOUND'}")
            print(f"    files      = {[f.path for f in project.project_files]}")
    except Exception as exc:
        print(f"    ERROR: {exc}")
    print(f"    done in {_elapsed(t3)}\n")

    print(f"Total elapsed: {_elapsed(t0)}")


def main() -> None:
    parser = argparse.ArgumentParser()
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--paper-id", help="UUID of paper in DB")
    group.add_argument("--url", help="Direct Overleaf project URL")
    args = parser.parse_args()
    run(
        paper_id=uuid.UUID(args.paper_id) if args.paper_id else None,
        overleaf_url_arg=args.url,
    )


if __name__ == "__main__":
    main()

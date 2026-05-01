#!/usr/bin/env python3
"""Apply SQL files in backend/app/sql to Supabase/Postgres in order.

- Runs schema.sql first (baseline), then versioned migrations named
  like ``YYYYMMDD_description.sql`` sorted lexicographically.
- Tracks applied files in a ``_migrations`` table so reruns are safe.

Connection string is read from (first match wins):
    SUPABASE_DB_URL, DATABASE_URL

Usage:
    python backend/scripts/migrate_supabase.py           # apply pending
    python backend/scripts/migrate_supabase.py --status  # list state
    python backend/scripts/migrate_supabase.py --dry-run # plan only
"""

from __future__ import annotations

import argparse
import hashlib
import os
import re
import sys
from pathlib import Path

try:
    import psycopg2
except ImportError:
    print("psycopg2 not installed. Run: pip install -r backend/requirements.txt", file=sys.stderr)
    sys.exit(1)

try:
    from dotenv import load_dotenv
except ImportError:
    load_dotenv = None

REPO_ROOT = Path(__file__).resolve().parents[2]
SQL_DIR = REPO_ROOT / "backend" / "app" / "sql"
BASELINE = "schema.sql"
MIGRATION_PATTERN = re.compile(r"^\d{6,}_.+\.sql$")


def fail(msg: str) -> "None":
    print(f"migrate: {msg}", file=sys.stderr)
    sys.exit(1)


def load_env() -> None:
    if load_dotenv is None:
        return
    for candidate in (REPO_ROOT / "backend" / ".env", REPO_ROOT / ".env"):
        if candidate.exists():
            load_dotenv(candidate, override=False)


def get_dsn() -> str:
    dsn = (os.environ.get("SUPABASE_DB_URL") or os.environ.get("DATABASE_URL") or "").strip()
    if not dsn:
        fail("missing SUPABASE_DB_URL (or DATABASE_URL). Get it from Supabase → Settings → Database → Connection string.")
    return dsn


def discover_files() -> list[Path]:
    if not SQL_DIR.exists():
        fail(f"sql directory missing: {SQL_DIR}")

    baseline = SQL_DIR / BASELINE
    migrations: list[Path] = []
    for entry in sorted(SQL_DIR.iterdir()):
        if entry.name == BASELINE or not entry.name.endswith(".sql"):
            continue
        if not MIGRATION_PATTERN.match(entry.name):
            fail(f"invalid migration filename (expected ``NNNNNN_name.sql``): {entry.name}")
        migrations.append(entry)

    ordered: list[Path] = []
    if baseline.exists():
        ordered.append(baseline)
    ordered.extend(migrations)
    if not ordered:
        fail(f"no sql files found in {SQL_DIR}")
    return ordered


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def ensure_tracking_table(cur) -> None:
    cur.execute(
        """
        create table if not exists _migrations (
            filename   text primary key,
            checksum   text not null,
            applied_at timestamptz not null default now()
        )
        """
    )


def applied_map(cur) -> dict[str, str]:
    cur.execute("select filename, checksum from _migrations")
    return {row[0]: row[1] for row in cur.fetchall()}


def apply_file(conn, path: Path) -> None:
    sql_text = path.read_text(encoding="utf-8")
    digest = sha256(path)
    with conn.cursor() as cur:
        cur.execute(sql_text)
        cur.execute(
            "insert into _migrations(filename, checksum) values (%s, %s) "
            "on conflict (filename) do update set checksum = excluded.checksum, applied_at = now()",
            (path.name, digest),
        )
    conn.commit()


def cmd_status(conn, files: list[Path]) -> int:
    with conn.cursor() as cur:
        ensure_tracking_table(cur)
        conn.commit()
        applied = applied_map(cur)

    print(f"sql dir: {SQL_DIR.relative_to(REPO_ROOT)}")
    print(f"{len(files)} file(s) discovered\n")
    for path in files:
        state = "applied " if path.name in applied else "pending "
        drift = ""
        if path.name in applied and applied[path.name] != sha256(path):
            drift = "  [checksum drift!]"
        print(f"  [{state}] {path.name}{drift}")
    return 0


def cmd_migrate(conn, files: list[Path], dry_run: bool) -> int:
    with conn.cursor() as cur:
        ensure_tracking_table(cur)
        conn.commit()
        applied = applied_map(cur)

    pending = [p for p in files if p.name not in applied]

    drift = [p.name for p in files if p.name in applied and applied[p.name] != sha256(p)]
    if drift:
        print("warning: checksum drift detected for already-applied files:", ", ".join(drift))

    if not pending:
        print("nothing to apply — database is up to date.")
        return 0

    print(f"{len(pending)} pending migration(s):")
    for path in pending:
        print(f"  - {path.name}")

    if dry_run:
        print("\ndry-run: no changes made.")
        return 0

    print()
    for path in pending:
        print(f"applying {path.name} ...", flush=True)
        try:
            apply_file(conn, path)
        except Exception as exc:  # noqa: BLE001
            conn.rollback()
            fail(f"failed on {path.name}: {exc}")
        print(f"  OK: {path.name}")

    print("\nall migrations applied.")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Apply backend/app/sql files to Supabase.")
    parser.add_argument("--status", action="store_true", help="show applied/pending state and exit")
    parser.add_argument("--dry-run", action="store_true", help="print plan without running")
    args = parser.parse_args()

    load_env()
    files = discover_files()
    dsn = get_dsn()

    try:
        conn = psycopg2.connect(dsn)
    except Exception as exc:  # noqa: BLE001
        fail(f"could not connect to database: {exc}")

    try:
        if args.status:
            return cmd_status(conn, files)
        return cmd_migrate(conn, files, args.dry_run)
    finally:
        conn.close()


if __name__ == "__main__":
    sys.exit(main())

from __future__ import annotations

import os

from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

load_dotenv()


class Base(DeclarativeBase):
    pass


_engine = None
_session_factory = None


def get_engine():
    global _engine
    if _engine is None:
        url = (
            os.environ.get("DATABASE_DIRECT_URL")
            or os.environ.get("SUPABASE_DB_URL")
            or os.environ.get("DATABASE_URL")
        )
        if not url:
            raise RuntimeError(
                "DATABASE_DIRECT_URL, SUPABASE_DB_URL, or DATABASE_URL environment variable is not set."
            )
        # Strip pgbouncer param — SQLAlchemy doesn't recognise it
        url = url.replace("?pgbouncer=true", "").replace("&pgbouncer=true", "")
        _engine = create_engine(url)
    return _engine


def get_session_factory():
    global _session_factory
    if _session_factory is None:
        _session_factory = sessionmaker(bind=get_engine(), autocommit=False, autoflush=False)
    return _session_factory

from dotenv import load_dotenv
import os
import time
import httpx
from supabase import create_client, ClientOptions

load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")


supabase = create_client(
    SUPABASE_URL,
    SUPABASE_KEY,
    options=ClientOptions(storage_client_timeout=300),
)


# supabase-py keeps a long-lived HTTP/2 connection pool. Supabase/Cloudflare
# silently closes idle HTTP/2 sockets, so the next call can raise
# `httpx.RemoteProtocolError: Server disconnected`. Some httpcore/http2
# versions can also raise KeyError while closing a reused stream. These are
# transient — retrying forces httpx to discard the bad socket and open a fresh one.
_TRANSIENT_ERRORS = (
    KeyError,
    httpx.RemoteProtocolError,
    httpx.ReadError,
    httpx.ConnectError,
    httpx.TransportError,
)


def db_call(fn, *args, retries: int = 2, base_delay: float = 0.2, **kwargs):
    """Run a supabase query with retries on transient connection errors.

    Retries up to ``retries`` times with exponential backoff before re-raising.
    """
    for attempt in range(retries + 1):
        try:
            return fn(*args, **kwargs)
        except _TRANSIENT_ERRORS:
            if attempt >= retries:
                raise
            time.sleep(base_delay * (2 ** attempt))


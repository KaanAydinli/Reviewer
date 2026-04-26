from dotenv import load_dotenv
import os
import httpx
from supabase import create_client

load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")


supabase = create_client(SUPABASE_URL, SUPABASE_KEY)

# Force HTTP/1.1 on the PostgREST session.
# Why: postgrest-py defaults to http2=True, and idle HTTP/2 connections in
# httpx's pool get silently closed by Supabase, causing the next request to
# fail with `httpx.RemoteProtocolError: Server disconnected`.
_postgrest = supabase.postgrest
_postgrest.session.close()
_postgrest.session = httpx.Client(
    base_url=str(_postgrest.base_url),
    headers=_postgrest.headers,
    timeout=_postgrest.timeout,
    verify=_postgrest.verify,
    follow_redirects=True,
    http2=False,
)

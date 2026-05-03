import os

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.auth.auth_model import User
from app.auth.dependencies import get_current_user


PLAYWRIGHT_BASE_URL = os.getenv("PLAYWRIGHT_BASE_URL", "http://localhost:2500")

router = APIRouter(prefix="/playwright", tags=["playwright"])


class ReviewRequest(BaseModel):
    project_name_or_link: str = Field(
        min_length=1,
        description="Overleaf project name or direct project link",
    )
    file_name: str | None = Field(
        default=None,
        description="Name of the .tex file inside the project to review (e.g. main.tex)",
    )


@router.post("/review")
async def run_playwright_review(
    payload: ReviewRequest,
    _current_user: User = Depends(get_current_user),
):
    handshake_secret = os.getenv("PLAYWRIGHT_HANDSHAKE_SECRET")
    handshake_header = os.getenv(
        "PLAYWRIGHT_HANDSHAKE_HEADER",
        "X-Playwright-Handshake",
    )

    if not handshake_secret:
        raise HTTPException(
            status_code=500,
            detail="PLAYWRIGHT_HANDSHAKE_SECRET is not configured",
        )

    target_url = f"{PLAYWRIGHT_BASE_URL}/api/review/run"

    request_body: dict[str, str] = {
        "projectNameOrLink": payload.project_name_or_link,
    }
    if payload.file_name and payload.file_name.strip():
        request_body["fileName"] = payload.file_name.strip()

    try:
        async with httpx.AsyncClient(timeout=300.0) as client:
            response = await client.post(
                target_url,
                headers={handshake_header: handshake_secret},
                json=request_body,
            )
    except httpx.RequestError as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Playwright service is unreachable: {exc}",
        ) from exc

    if response.status_code >= 400:
        try:
            detail = response.json()
        except ValueError:
            detail = response.text

        raise HTTPException(status_code=response.status_code, detail=detail)

    return response.json()

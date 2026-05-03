"""
Admin routes — restricted to authenticated admins only.

Security model:
  - Admin identity is verified via JWT (same cookie system) PLUS a check
    against the `admins` table in the database.
  - All sensitive operations (host creation, lab creation) are server-side only.
  - No credentials are ever returned to the frontend.

Endpoints:
  POST /admin/login            — Admin login (returns HttpOnly auth cookie)
  GET  /admin/me               — Verify current user is an admin
  POST /admin/hosts            — Create a new host account
  POST /admin/labs             — Create a lab and assign it to a host
  GET  /admin/hosts            — List all host users
  GET  /admin/labs             — List all labs
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, EmailStr

from app.config import get_settings
from app.auth.auth_schema import LoginRequest
from app.auth.auth_service import login_user, register_user
from app.auth.auth_schema import RegisterRequest
from app.auth.dependencies import get_current_user
from app.auth.auth_model import User
from app.db.auth_repository import get_user_by_email, is_admin, promote_to_admin
from app.lab.lab_service import create_lab, get_all_labs, admin_update_lab_name

router = APIRouter(prefix="/admin", tags=["admin"])
_settings = get_settings()


# ---------- Schemas ----------

class AdminLoginRequest(BaseModel):
    email: EmailStr
    password: str
    admin_secret: str


class CreateHostRequest(BaseModel):
    email: EmailStr
    password: str
    display_name: str | None = None


class AdminCreateLabRequest(BaseModel):
    host_email: EmailStr          # The host user who will own the lab
    name: str
    display_name: str | None = None  # Host display name inside the lab
    definition: str | None = None


# ---------- Admin Requirement ----------

def _require_admin(current_user: User = Depends(get_current_user)) -> User:
    if not is_admin(current_user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required.",
        )
    return current_user


# ---------- Admin Authentication ----------

@router.post("/login")
def admin_login(data: AdminLoginRequest, response: Response):
    """Verify credentials and admin secret, issue HttpOnly auth cookie."""
    # Validate admin secret
    if data.admin_secret != _settings.ADMIN_SECRET:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid admin secret.",
        )

    # Validate credentials
    try:
        token = login_user(LoginRequest(email=data.email, password=data.password))
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e))

    # Verify admin privileges
    user = get_user_by_email(data.email)
    if not user or not is_admin(user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account does not have admin privileges.",
        )

    response.set_cookie(
        key=_settings.AUTH_COOKIE,
        value=token,
        httponly=True,
        secure=_settings.COOKIE_SECURE,
        samesite=_settings.COOKIE_SAMESITE,
        max_age=_settings.COOKIE_MAX_AGE,
    )
    return {"message": "Admin login successful"}


@router.get("/me")
def admin_me(admin: User = Depends(_require_admin)):
    """Verify admin session — used by admin dashboard on load."""
    return {
        "id": admin.id,
        "email": admin.email,
        "is_admin": True,
    }


# ---------- Host Management ----------

@router.post("/hosts", status_code=status.HTTP_201_CREATED)
def create_host(
    data: CreateHostRequest,
    admin: User = Depends(_require_admin),
):
    """Create new host account or mark existing user as eligible host."""
    # Lookup or create user
    user = get_user_by_email(data.email)
    
    if not user:
        try:
            user = register_user(RegisterRequest(email=data.email, password=data.password))
        except ValueError as e:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    # Mark as eligible host candidate
    from app.db.db import supabase, db_call
    db_call(lambda: supabase.table("host_candidates").upsert({"user_id": user.id}).execute())

    return {
        "message": f"Account '{data.email}' is now an eligible host.",
        "user_id": user.id,
        "email": user.email,
    }


@router.get("/hosts")
def list_hosts(admin: User = Depends(_require_admin)):
    """Return users eligible to be hosts (candidates or active lab owners)."""
    from app.db.db import supabase, db_call
    from app.db.auth_repository import is_admin
    from app.db.lab_repository import get_all_host_ids

    # Fetch all users (exclude system accounts)
    result = db_call(
        lambda: supabase.table("users")
        .select("id, email")
        .or_("is_system.is.null,is_system.eq.false")
        .execute()
    )
    all_users = result.data or []

    # Fetch candidates and active hosts
    candidates_result = db_call(lambda: supabase.table("host_candidates").select("user_id").execute())
    candidate_ids = {row["user_id"] for row in (candidates_result.data or [])}
    active_host_ids = set(get_all_host_ids())
    
    hosts = []
    for u in all_users:
        user_id = u["id"]
        # Skip admins
        if is_admin(user_id):
            continue
        # Mark eligible candidates or active owners
        is_eligible = (user_id in candidate_ids) or (user_id in active_host_ids)
        if is_eligible:
            hosts.append({
                "id": user_id, 
                "email": u["email"],
                "status": "Active Host" if user_id in active_host_ids else "Eligible Candidate"
            })
            
    return {"hosts": hosts}


# ---------- Lab Management ----------

@router.post("/labs", status_code=status.HTTP_201_CREATED)
def admin_create_lab(
    data: AdminCreateLabRequest,
    admin: User = Depends(_require_admin),
):
    """Create a lab and assign to an existing host by email."""
    host = get_user_by_email(data.host_email)
    if not host:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No user found with email '{data.host_email}'. Create the host account first.",
        )

    try:
        lab = create_lab(
            user_id=host.id,
            name=data.name,
            display_name=data.display_name or host.email,
            definition=data.definition,
            admin_override=True,
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    return {
        "message": "Lab created successfully.",
        "lab_id": lab.id,
        "lab_name": lab.name,
        "host_id": host.id,
        "host_email": host.email,
        "invite_code": lab.invite_code,
    }


@router.get("/labs")
def list_all_labs(admin: User = Depends(_require_admin)):
    """Return every lab in the system with its host info."""
    labs = get_all_labs()
    return {"labs": [
        {
            "id": lab.id,
            "name": lab.name,
            "host_id": lab.host_id,
            "host_display_name": lab.host_display_name,
            "invite_code": lab.invite_code,
            "member_count": lab.member_count,
            "created_at": lab.created_at.isoformat(),
        }
        for lab in labs
    ]}


class UpdateLabNameRequest(BaseModel):
    name: str


@router.patch("/labs/{lab_id}")
def update_lab_name(
    lab_id: str,
    data: UpdateLabNameRequest,
    admin: User = Depends(_require_admin),
):
    """
    Update a lab's name. Enforces case-insensitive uniqueness.
    """
    try:
        lab = admin_update_lab_name(lab_id, data.name)
        return {
            "message": "Lab name updated successfully.",
            "lab_id": lab.id,
            "new_name": lab.name,
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

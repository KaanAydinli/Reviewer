from pydantic import BaseModel, EmailStr
from typing import Optional


# ============================================================
# Base user schema
# ============================================================

class UserBase(BaseModel):
    email: EmailStr


# ============================================================
# Register
# ============================================================


class RegisterRequest(UserBase):
    password: str
    invite_token: Optional[str] = None
    
    """
    invite_token is optional.
    If present → user is joining via lab invite link.
    If None → normal signup.
    
    """


# ============================================================
# Login
# ============================================================

class LoginRequest(BaseModel):
    email: EmailStr
    password: str

class GoogleLoginRequest(BaseModel):
    access_token: str  # The access token returned by Google's useGoogleLogin



# ============================================================
# Token response
# ============================================================

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    is_new_user: bool = False


# ============================================================
# Password Reset
# ============================================================

class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str

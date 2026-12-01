"""Session and role authorization helpers for the FastAPI API."""

import hashlib
import secrets
from typing import Any

from fastapi import Cookie, Depends, HTTPException, Request
from pwdlib import PasswordHash

from app.core.database import get_pool

password_hash = PasswordHash.recommended()
SESSION_COOKIE = "serodeep_session"
SESSION_TTL_SECONDS = 60 * 60 * 24 * 7
ROLE_PERMISSIONS = {
    "unassigned": [],
    "viewer": ["run_sample_models", "download_reports"],
    "ml_analyst": ["upload_models", "run_sample_models", "download_reports"],
    "workspace_admin": [
        "upload_models",
        "validate_server_paths",
        "run_server_paths",
        "run_sample_models",
        "download_reports",
    ],
}


def hash_password(value: str) -> str:
    return password_hash.hash(value)


def verify_password(value: str, encoded: str) -> bool:
    try:
        return password_hash.verify(value, encoded)
    except (ValueError, TypeError):
        return False


def hash_session_token(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def new_session_token() -> str:
    return secrets.token_urlsafe(32)


def user_payload(row: Any) -> dict[str, Any]:
    role = row["role"]
    return {
        "id": str(row["id"]),
        "email": row["email"],
        "name": row["full_name"],
        "full_name": row["full_name"],
        "workspace_name": row["workspace_name"],
        "role": role,
        "permissions": ROLE_PERMISSIONS.get(role, []),
    }


async def current_user(
    request: Request,
    session_token: str | None = Cookie(default=None, alias=SESSION_COOKIE),
) -> dict[str, Any]:
    if not session_token:
        raise HTTPException(status_code=401, detail="Sign in to continue.")

    pool = await get_pool()
    row = await pool.fetchrow(
        """
        SELECT u.id, u.email, u.full_name, u.workspace_name, u.role
        FROM serodeep_auth.sessions AS s
        JOIN serodeep_auth.users AS u ON u.id = s.user_id
        WHERE s.token_hash = $1 AND s.expires_at > NOW()
        """,
        hash_session_token(session_token),
    )
    if row is None:
        raise HTTPException(status_code=401, detail="Your session is invalid or has expired.")

    request.state.user = user_payload(row)
    return request.state.user


def require_permission(permission: str):
    async def check_permission(user: dict[str, Any] = Depends(current_user)) -> dict[str, Any]:
        if permission not in user["permissions"]:
            raise HTTPException(status_code=403, detail="Your account does not have permission to perform this action.")
        return user

    return check_permission


def session_cookie_options(secure: bool, same_site: str) -> dict[str, Any]:
    return {
        "key": SESSION_COOKIE,
        "httponly": True,
        "secure": secure,
        "samesite": same_site,
        "path": "/",
        "max_age": SESSION_TTL_SECONDS,
    }

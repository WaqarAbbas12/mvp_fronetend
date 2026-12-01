"""Email/password and Google OAuth authentication endpoints."""

import hmac
import secrets
from typing import Annotated
from urllib.parse import urlencode

import asyncpg
import httpx
from fastapi import APIRouter, Cookie, Depends, HTTPException, Request, Response
from fastapi.responses import RedirectResponse
from google.auth.transport.requests import Request as GoogleRequest
from google.oauth2 import id_token
from pydantic import BaseModel, EmailStr, Field
from starlette.concurrency import run_in_threadpool

from app.core.auth import (
    SESSION_COOKIE,
    SESSION_TTL_SECONDS,
    current_user,
    hash_password,
    hash_session_token,
    new_session_token,
    session_cookie_options,
    user_payload,
    verify_password,
)
from app.core.config import settings
from app.core.database import get_pool

router = APIRouter()


class Credentials(BaseModel):
    email: EmailStr
    password: str = Field(min_length=12, max_length=128)


class Registration(Credentials):
    workspace_name: str = Field(min_length=2, max_length=120)


async def create_session(connection, user_id: str) -> str:
    raw_token = new_session_token()
    await connection.execute(
        """
        INSERT INTO serodeep_auth.sessions (token_hash, user_id, expires_at)
        VALUES ($1, $2::uuid, NOW() + ($3 * INTERVAL '1 second'))
        """,
        hash_session_token(raw_token),
        user_id,
        SESSION_TTL_SECONDS,
    )
    return raw_token


def set_session_cookie(response: Response, raw_token: str) -> None:
    response.set_cookie(value=raw_token, **session_cookie_options(settings.AUTH_COOKIE_SECURE, settings.AUTH_COOKIE_SAMESITE))


@router.post("/register", status_code=201, summary="Create an account")
async def register(payload: Registration, response: Response):
    email = str(payload.email).strip().lower()
    workspace_name = payload.workspace_name.strip()
    if not workspace_name:
        raise HTTPException(status_code=422, detail="Enter a workspace name.")

    encoded_password = await run_in_threadpool(hash_password, payload.password)
    role = "viewer"
    pool = await get_pool()

    try:
        async with pool.acquire() as connection:
            async with connection.transaction():
                row = await connection.fetchrow(
                    """
                    INSERT INTO serodeep_auth.users (email, full_name, workspace_name, password_hash, role)
                    VALUES ($1, $2, $3, $4, $5)
                    RETURNING id, email, full_name, workspace_name, role
                    """,
                    email,
                    email.partition("@")[0],
                    workspace_name,
                    encoded_password,
                    role,
                )
                raw_token = await create_session(connection, str(row["id"]))
    except Exception as error:
        import asyncpg

        if isinstance(error, asyncpg.UniqueViolationError):
            raise HTTPException(status_code=409, detail="An account with this email already exists.") from error
        raise

    set_session_cookie(response, raw_token)
    user = user_payload(row)
    return {"user": user, "permissions": user["permissions"]}


@router.post("/login", summary="Start a secure session")
async def login(payload: Credentials, response: Response):
    email = str(payload.email).strip().lower()
    pool = await get_pool()
    row = await pool.fetchrow(
        """
        SELECT id, email, full_name, workspace_name, role, password_hash
        FROM serodeep_auth.users
        WHERE email = $1
        """,
        email,
    )

    if row is None or not row["password_hash"] or not await run_in_threadpool(verify_password, payload.password, row["password_hash"]):
        raise HTTPException(status_code=401, detail="Email or password is incorrect.")

    user = user_payload(row)
    async with pool.acquire() as connection:
        raw_token = await create_session(connection, str(row["id"]))
    set_session_cookie(response, raw_token)
    return {"user": user, "permissions": user["permissions"]}


GOOGLE_STATE_COOKIE = "serodeep_google_state"
GOOGLE_NONCE_COOKIE = "serodeep_google_nonce"
GOOGLE_OAUTH_COOKIE_PATH = "/api/v1/auth/google"
GOOGLE_AUTHORIZATION_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token"


def google_settings_ready() -> bool:
    return bool(settings.GOOGLE_CLIENT_ID and settings.GOOGLE_CLIENT_SECRET and settings.GOOGLE_REDIRECT_URI)


@router.get("/providers", summary="List configured authentication providers")
def auth_providers():
    return {"email_password": True, "google": google_settings_ready()}


def clear_google_oauth_cookies(response: Response) -> None:
    for cookie_name in (GOOGLE_STATE_COOKIE, GOOGLE_NONCE_COOKIE):
        response.delete_cookie(
            key=cookie_name,
            path=GOOGLE_OAUTH_COOKIE_PATH,
            secure=settings.AUTH_COOKIE_SECURE,
            httponly=True,
            samesite="lax",
        )


def google_login_failure() -> RedirectResponse:
    response = RedirectResponse(url="/login?error=google", status_code=303)
    clear_google_oauth_cookies(response)
    return response


@router.get("/google/start", summary="Start Google sign-in")
async def google_start():
    if not google_settings_ready():
        raise HTTPException(status_code=503, detail="Google sign-in is not configured.")

    state = secrets.token_urlsafe(32)
    nonce = secrets.token_urlsafe(32)
    query = urlencode({
        "client_id": settings.GOOGLE_CLIENT_ID,
        "redirect_uri": settings.GOOGLE_REDIRECT_URI,
        "response_type": "code",
        "scope": "openid email profile",
        "state": state,
        "nonce": nonce,
        "prompt": "select_account",
    })
    response = RedirectResponse(url=f"{GOOGLE_AUTHORIZATION_ENDPOINT}?{query}", status_code=302)
    for cookie_name, value in ((GOOGLE_STATE_COOKIE, state), (GOOGLE_NONCE_COOKIE, nonce)):
        response.set_cookie(
            key=cookie_name,
            value=value,
            max_age=600,
            path=GOOGLE_OAUTH_COOKIE_PATH,
            secure=settings.AUTH_COOKIE_SECURE,
            httponly=True,
            samesite="lax",
        )
    return response


@router.get("/google/callback", summary="Complete Google sign-in")
async def google_callback(
    request: Request,
    code: str | None = None,
    state: str | None = None,
    error: str | None = None,
):
    expected_state = request.cookies.get(GOOGLE_STATE_COOKIE)
    expected_nonce = request.cookies.get(GOOGLE_NONCE_COOKIE)
    if error or not code or not state or not expected_state or not expected_nonce:
        return google_login_failure()
    if not hmac.compare_digest(state, expected_state) or not google_settings_ready():
        return google_login_failure()

    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(12.0)) as client:
            token_response = await client.post(
                GOOGLE_TOKEN_ENDPOINT,
                data={
                    "code": code,
                    "client_id": settings.GOOGLE_CLIENT_ID,
                    "client_secret": settings.GOOGLE_CLIENT_SECRET,
                    "redirect_uri": settings.GOOGLE_REDIRECT_URI,
                    "grant_type": "authorization_code",
                },
            )
            token_response.raise_for_status()
            token_payload = token_response.json()

        raw_id_token = token_payload.get("id_token")
        if not isinstance(raw_id_token, str):
            return google_login_failure()

        identity = await run_in_threadpool(
            id_token.verify_oauth2_token,
            raw_id_token,
            GoogleRequest(),
            settings.GOOGLE_CLIENT_ID,
        )
        if not hmac.compare_digest(str(identity.get("nonce", "")), expected_nonce):
            return google_login_failure()
        if identity.get("email_verified") is not True:
            return google_login_failure()

        subject = identity.get("sub")
        email = str(identity.get("email", "")).strip().lower()
        if not isinstance(subject, str) or not subject or not email:
            return google_login_failure()

        full_name = str(identity.get("name") or email.partition("@")[0]).strip()[:200]
        bootstrap_email = (settings.AUTH_BOOTSTRAP_ADMIN_EMAIL or "").strip().lower()
        pool = await get_pool()
        async with pool.acquire() as connection:
            async with connection.transaction():
                row = await connection.fetchrow(
                    """
                    SELECT id, email, full_name, workspace_name, role, google_subject
                    FROM serodeep_auth.users
                    WHERE google_subject = $1
                    FOR UPDATE
                    """,
                    subject,
                )
                if row is None:
                    row = await connection.fetchrow(
                        """
                        SELECT id, email, full_name, workspace_name, role, google_subject
                        FROM serodeep_auth.users
                        WHERE email = $1
                        FOR UPDATE
                        """,
                        email,
                    )
                if row:
                    if row["google_subject"] and row["google_subject"] != subject:
                        return google_login_failure()
                    row = await connection.fetchrow(
                        """
                        UPDATE serodeep_auth.users
                        SET email = $2,
                            google_subject = $1,
                            full_name = CASE WHEN full_name = split_part(email, '@', 1) THEN $3 ELSE full_name END
                        WHERE id = $4
                        RETURNING id, email, full_name, workspace_name, role
                        """,
                        subject,
                        email,
                        full_name,
                        row["id"],
                    )
                else:
                    role = "workspace_admin" if bootstrap_email and email == bootstrap_email else "viewer"
                    row = await connection.fetchrow(
                        """
                        INSERT INTO serodeep_auth.users
                            (email, full_name, workspace_name, password_hash, role, google_subject)
                        VALUES ($1, $2, 'Personal workspace', NULL, $3, $4)
                        RETURNING id, email, full_name, workspace_name, role
                        """,
                        email,
                        full_name,
                        role,
                        subject,
                    )
                raw_session_token = await create_session(connection, str(row["id"]))

        response = RedirectResponse(url="/account", status_code=303)
        set_session_cookie(response, raw_session_token)
        clear_google_oauth_cookies(response)
        return response
    except (httpx.HTTPError, ValueError, KeyError, asyncpg.PostgresError):
        return google_login_failure()
    except Exception:
        return google_login_failure()


@router.post("/logout", summary="End the current session")
async def logout(
    response: Response,
    session_token: Annotated[str | None, Cookie(alias=SESSION_COOKIE)] = None,
):
    if session_token:
        pool = await get_pool()
        await pool.execute(
            "DELETE FROM serodeep_auth.sessions WHERE token_hash = $1",
            hash_session_token(session_token),
        )
    response.delete_cookie(
        key=SESSION_COOKIE,
        path="/",
        secure=settings.AUTH_COOKIE_SECURE,
        httponly=True,
        samesite=settings.AUTH_COOKIE_SAMESITE,
    )
    return {"ok": True}


@router.get("/me", summary="Get the current authenticated account")
async def me(user: dict = Depends(current_user)):
    return {"user": user, "permissions": user["permissions"]}

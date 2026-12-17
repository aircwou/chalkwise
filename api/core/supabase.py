"""Supabase Auth token verification."""

from __future__ import annotations

import logging
from dataclasses import dataclass

import httpx

from . import config
from .errors import FriendlyError, service_not_set_up, sign_in_again

log = logging.getLogger("chalkwise.supabase")
TIMEOUT = httpx.Timeout(10.0)


@dataclass
class User:
    id: str
    email: str
    token: str


def _headers(token: str, extra: dict | None = None) -> dict:
    headers = {
        "apikey": config.supabase_anon_key(),
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
    }
    if extra:
        headers.update(extra)
    return headers


def _check_configured() -> None:
    if not config.supabase_configured():
        raise service_not_set_up("sign-in service")


def token_from_header(authorization: str | None) -> str:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise sign_in_again()
    token = authorization.split(" ", 1)[1].strip()
    if not token:
        raise sign_in_again()
    return token


def verify_user(authorization: str | None) -> User:
    """Ask Supabase Auth who owns this access token (verifies signature and expiry)."""
    _check_configured()
    token = token_from_header(authorization)
    try:
        response = httpx.get(
            f"{config.supabase_url()}/auth/v1/user",
            headers=_headers(token),
            timeout=TIMEOUT,
        )
    except httpx.HTTPError as exc:
        log.error("supabase auth unreachable: %s", type(exc).__name__)
        raise FriendlyError(
            "We couldn't check your sign-in just now. Please try again in a moment.",
            503,
            "auth_unreachable",
        ) from exc
    if response.status_code in (401, 403):
        raise sign_in_again()
    if response.status_code != 200:
        log.error("auth failed %s", response.status_code)
        raise FriendlyError(
            "We couldn't check your sign-in just now. Please try again in a moment.",
            503,
            "auth_error",
        )
    data = response.json()
    if not data.get("id"):
        raise sign_in_again()
    return User(id=data["id"], email=data.get("email") or "", token=token)

"""Supabase access from Python.

Every call is made *as the signed-in professor* (their own access token), so
Supabase's row-level security decides what they may read or change. No
service-role key is needed or used.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from datetime import datetime, timezone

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
            f"{config.supabase_url()}/auth/v1/user", headers=_headers(token), timeout=TIMEOUT
        )
    except httpx.HTTPError as exc:
        log.error("supabase auth unreachable: %s", exc)
        raise FriendlyError(
            "We couldn't check your sign-in just now. Please try again in a moment.", 503, "auth_unreachable"
        ) from exc
    if response.status_code in (401, 403):
        raise sign_in_again()
    if response.status_code != 200:
        log.error("supabase auth error %s: %s", response.status_code, response.text[:300])
        raise FriendlyError(
            "We couldn't check your sign-in just now. Please try again in a moment.", 503, "auth_error"
        )
    data = response.json()
    if not data.get("id"):
        raise sign_in_again()
    return User(id=data["id"], email=data.get("email") or "", token=token)


# ---- Daily usage (shared free keys) ------------------------------------------------

def today_utc() -> str:
    return datetime.now(timezone.utc).date().isoformat()


def usage_today(user: User) -> int:
    """How many creations this professor has made today. Returns 0 if the
    usage table is missing, so a half-finished setup never blocks teaching."""
    try:
        response = httpx.get(
            f"{config.supabase_url()}/rest/v1/generation_usage",
            params={"select": "count", "day": f"eq.{today_utc()}"},
            headers=_headers(user.token),
            timeout=TIMEOUT,
        )
        if response.status_code == 200:
            rows = response.json()
            return int(rows[0]["count"]) if rows else 0
        log.warning("usage lookup failed %s: %s", response.status_code, response.text[:200])
    except (httpx.HTTPError, ValueError, KeyError, TypeError) as exc:
        log.warning("usage lookup error: %s", exc)
    return 0


def record_generation(user: User) -> None:
    try:
        response = httpx.post(
            f"{config.supabase_url()}/rest/v1/rpc/record_generation",
            json={},
            headers=_headers(user.token),
            timeout=TIMEOUT,
        )
        if response.status_code >= 300:
            log.warning("record_generation failed %s: %s", response.status_code, response.text[:200])
    except httpx.HTTPError as exc:
        log.warning("record_generation error: %s", exc)


# ---- Saved materials ----------------------------------------------------------------

MATERIAL_COLUMNS = "id,course_name,title,tool,inputs,sections,created_at,updated_at"


def _materials_url() -> str:
    return f"{config.supabase_url()}/rest/v1/materials"


def _raise_for(response: httpx.Response, action: str) -> None:
    if response.status_code in (401, 403):
        raise sign_in_again()
    if response.status_code == 404 and "relation" in response.text:
        raise service_not_set_up("saved materials table")
    if response.status_code >= 300:
        log.error("materials %s failed %s: %s", action, response.status_code, response.text[:300])
        raise FriendlyError(
            f"We couldn't {action} your material just now. Please try again.", 502, "materials_error"
        )


def _request(method: str, user: User, action: str, **kwargs) -> httpx.Response:
    try:
        response = httpx.request(method, _materials_url(), timeout=TIMEOUT, **kwargs)
    except httpx.HTTPError as exc:
        log.error("materials %s unreachable: %s", action, exc)
        raise FriendlyError(
            f"We couldn't {action} your material just now. Please check your connection and try again.",
            503,
            "materials_unreachable",
        ) from exc
    _raise_for(response, action)
    return response


def list_materials(user: User) -> list[dict]:
    response = _request(
        "GET",
        user,
        "load",
        params={"select": MATERIAL_COLUMNS, "order": "updated_at.desc", "limit": "500"},
        headers=_headers(user.token),
    )
    return response.json()


def create_material(user: User, record: dict) -> dict:
    response = _request(
        "POST",
        user,
        "save",
        params={"select": MATERIAL_COLUMNS},
        json=record,
        headers=_headers(user.token, {"Prefer": "return=representation"}),
    )
    rows = response.json()
    return rows[0] if rows else {}


def update_material(user: User, material_id: str, changes: dict) -> dict:
    response = _request(
        "PATCH",
        user,
        "update",
        params={"id": f"eq.{material_id}", "select": MATERIAL_COLUMNS},
        json=changes,
        headers=_headers(user.token, {"Prefer": "return=representation"}),
    )
    rows = response.json()
    if not rows:
        raise FriendlyError("We couldn't find that material. It may have been deleted.", 404, "not_found")
    return rows[0]


def delete_material(user: User, material_id: str) -> None:
    _request(
        "DELETE",
        user,
        "delete",
        params={"id": f"eq.{material_id}"},
        headers=_headers(user.token),
    )

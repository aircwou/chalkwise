"""Only the API login has membership in cw_backend. Set identity per transaction."""

import os, json, base64
from contextlib import contextmanager
import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb as Jsonb
from fastapi import Header
from . import supabase, config
from .errors import FriendlyError


def require(ok, message="Access denied.", status=403):
    if not ok:
        raise FriendlyError(message, status, "conflict" if status == 409 else "blocked")


@contextmanager
def db(user):
    require(
        os.getenv("CW_DATABASE_URL"),
        "Workspace storage isn't configured. Your changes are still in this tab.",
        503,
    )
    try:
        with psycopg.connect(
            os.environ["CW_DATABASE_URL"],
            row_factory=dict_row,
            prepare_threshold=None,
            connect_timeout=6,
        ) as c:
            c.execute("set local role cw_backend")
            c.execute("set local search_path=cw,pg_catalog")
            c.execute("select set_config('cw.viewer',%s,true)", (user.id,))
            yield c
    except psycopg.DataError:
        raise FriendlyError("Check the supplied values and try again.", 422) from None
    except psycopg.IntegrityError:
        raise FriendlyError(
            "That change conflicts with a saved record. Reload or save a copy.", 409
        ) from None
    except psycopg.Error:
        raise FriendlyError(
            "Storage unavailable. Keep this tab open and retry.", 503
        ) from None


def account(c, u):
    a = c.execute("select * from accounts where id=%s and active", (u.id,)).fetchone()
    require(a, "This account is inactive or needs an invitation.")
    return a


def identity(authorization: str | None = Header(None)):
    u = supabase.verify_user(authorization)
    with db(u) as c:
        u.account = account(c, u)
    return u


def professor(authorization: str | None = Header(None)):
    u = identity(authorization)
    require(u.account["role"] == "professor")
    return u


def elevated(u):
    # Only inspect the exact access token already verified by Supabase Auth.
    return (
        json.loads(base64.urlsafe_b64decode(u.token.split(".")[1] + "===")).get("aal")
        == "aal2"
    )


def admin(authorization: str | None = Header(None)):
    u = identity(authorization)
    require(
        u.account["role"] == "admin" and elevated(u),
        "Administrator verification required.",
    )
    return u


def defaults():
    return dict(
        paused=True,
        personal=False,
        drafts=False,
        domains=[],
        timezone="UTC",
        budget=0,
        quota=0,
        globalQuota=0,
        cost=0,
        escalation="",
        support="",
        retention="",
        deletion="",
        backup="",
        types="",
        rule="",
        mandatory="",
        disabled=[],
        models={"gemini": config.gemini_models(), "groq": config.groq_models()},
        routes={
            k: config.provider_order()
            for k in ["assignment", "rubric", "review", "rewrite", "feedback"]
        },
        draftProviders=[],
    )


def settings(c):
    row = c.execute("select * from settings order by version desc limit 1").fetchone()
    return {**defaults(), **row["data"], "version": row["version"]}


def audit(c, u, action, target, outcome="ok"):
    c.execute(
        "insert into audit(actor,action,target,outcome) values(%s,%s,%s,%s)",
        (u.id, action, str(target), outcome),
    )


def one(cur):
    r = cur.fetchone()
    require(r, "Record unavailable. Reload your workspace.", 404)
    return r

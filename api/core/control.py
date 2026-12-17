from contextlib import contextmanager
import os, time, re, uuid
from decimal import Decimal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from cryptography.fernet import Fernet
from fastapi import APIRouter, Depends
from . import ai, config
from .db import db, settings, require, account, defaults, Jsonb, admin, audit, one

router = APIRouter(prefix="/api/admin")
PROVIDERS = ("gemini", "groq")


def validate(s):
    try:
        ZoneInfo(s["timezone"])
    except (ZoneInfoNotFoundError, ValueError):
        require(False, "Choose a valid IANA time zone.", 422)
    require(
        set(s) == set(defaults())
        and set(s["routes"]) == set(defaults()["routes"])
        and set(s["models"]) == set(PROVIDERS),
        "Check configuration fields.",
        422,
    )
    for k in (
        "rule",
        "support",
        "retention",
        "backup",
        "types",
        "deletion",
        "escalation",
        "mandatory",
    ):
        require(
            isinstance(s.get(k), str) and len(s[k]) <= 8000,
            "Check control values.",
            422,
        )
        s[k] = s[k].strip()
    require(
        isinstance(s["disabled"], list) and set(s["disabled"]) <= set(s["routes"]),
        "Choose valid feature names.",
        422,
    )
    for k in ("personal", "paused", "drafts"):
        require(type(s[k]) is bool, "Check toggles.", 422)
    for k in ("quota", "globalQuota"):
        require(type(s[k]) is int and s[k] >= 0, "Use whole daily limits.", 422)
    for k in ("cost", "budget"):
        require(
            type(s[k]) in (int, float) and 0 <= s[k] < 1e9,
            "Check estimated cost and budget.",
            422,
        )
    for route in [*s["routes"].values(), s["draftProviders"]]:
        require(
            isinstance(route, list) and set(route) <= set(PROVIDERS),
            "Choose Gemini or Groq.",
            422,
        )
    for p, models in s["models"].items():
        allowed = config.gemini_models() if p == "gemini" else config.groq_models()
        require(
            isinstance(models, list) and set(models) <= set(allowed),
            "Use deployment-approved models.",
            422,
        )
    require(
        isinstance(s["domains"], list)
        and all(re.fullmatch(r"[a-z0-9.-]+\.[a-z]+", x) for x in s["domains"]),
        "Check approved domains.",
        422,
    )
    require(
        s["mandatory"]
        in ("", "Prohibited", "Limited", "Disclosed assistance", "Required"),
        "Check mandatory AI rule.",
        422,
    )
    if not s["paused"]:
        require(
            all(s[k] for k in ("budget", "cost", "quota", "globalQuota", "escalation")),
            "Set daily limits, cost and escalation contact first.",
            422,
        )
    if s["drafts"]:
        require(
            all(
                s[k]
                for k in (
                    "support",
                    "draftProviders",
                    "backup",
                    "retention",
                    "types",
                    "deletion",
                )
            )
            and s["routes"]["feedback"]
            and set(s["routes"]["feedback"]) <= set(s["draftProviders"]),
            "Confirm privacy terms and restrict feedback routing first.",
            422,
        )


def cipher():
    require(
        os.getenv("CW_KEY_SECRET"), "Configure CW_KEY_SECRET before managing keys.", 503
    )
    return Fernet(os.environ["CW_KEY_SECRET"])


def usage(c, u, s):
    return c.execute(
        """select count(*) filter(where owner=%s) as used,count(*) as volume,coalesce(sum(cost),0) as spend
 from attempts where source='shared' and at>=date_trunc('day',now(),%s)""",
        (u.id, s["timezone"]),
    ).fetchone()


def execute(
    u,
    feature,
    request,
    system,
    prompt,
    validator,
    schema=None,
    personal=None,
    test=None,
    version=None,
):
    with db(u) as c:
        s = settings(c)
        require(
            version is None or version == s["version"],
            "Configuration changed. Review the current disclosure and retry.",
            409,
        )
        if not test:
            require(
                not s["paused"] and feature not in s["disabled"],
                "Generation is paused. Your inputs remain available.",
                503,
            )
            if feature == "feedback":
                require(
                    s["drafts"] and version == s["version"],
                    "Student processing is disabled or consent needs renewal.",
                )
            if personal:
                require(s["personal"], "Personal keys are disabled.")
        require(
            c.execute(
                "insert into requests(id,owner) values(%s,%s) on conflict do nothing returning id",
                (request, u.id),
            ).fetchone(),
            "Duplicate request. Check the first result.",
            409,
        )
        stored = {x["provider"]: x for x in c.execute("select * from credentials")}
        order = list(test or s["routes"][feature])
        if feature == "feedback":
            order = [p for p in order if p in s["draftProviders"]]
        keys = {}
        for p in order:
            if test or personal:
                keys[p] = (test or personal).get(p, "")
            elif p in stored:
                keys[p] = (
                    cipher().decrypt(stored[p]["encrypted"]).decode()
                    if stored[p]["enabled"]
                    else ""
                )
            else:
                keys[p] = (
                    config.gemini_server_key()
                    if p == "gemini"
                    else config.groq_server_key()
                )
    require(
        any(keys.values()),
        "No eligible provider. Continue editing or contact support.",
        503,
    )

    @contextmanager
    def guard(provider, model):
        started = time.monotonic()
        with db(u) as c:
            c.execute("select pg_advisory_xact_lock(112211)")
            require(account(c, u)["role"] == ("admin" if test else "professor"))
            require(
                settings(c)["version"] == s["version"], "Settings changed. Retry.", 409
            )
            require(
                not one(
                    c.execute("select cancelled from requests where id=%s", (request,))
                )["cancelled"],
                "Cancelled.",
                409,
            )
            if not personal and not test:
                totals = usage(c, u, s)
                require(
                    totals["used"] < s["quota"]
                    and totals["volume"] < s["globalQuota"]
                    and totals["spend"] + Decimal(str(s["cost"]))
                    <= Decimal(str(s["budget"])),
                    f"Daily limit reached. Resets at midnight ({s['timezone']}). Continue editing.",
                    429,
                )
            aid = one(
                c.execute(
                    "insert into attempts(owner,request,provider,model,source,cost) values(%s,%s,%s,%s,%s,%s) returning id",
                    (
                        u.id,
                        request,
                        provider,
                        model,
                        "test" if test else "personal" if personal else "shared",
                        0 if test or personal else s["cost"],
                    ),
                )
            )["id"]
        result = "uncertain"
        token = ai.governed.set(True)
        try:
            yield
            result = "ok"
        except ai.ProviderError as e:
            result = (
                e.kind
                if e.kind in ("auth", "not_found", "rate_limit", "bad_output")
                else "uncertain"
            )
            raise
        finally:
            ai.governed.reset(token)
            with db(u) as c:
                c.execute(
                    "update attempts set result=%s,ms=%s where id=%s",
                    (result, int((time.monotonic() - started) * 1000), aid),
                )
                cancelled = one(
                    c.execute("select cancelled from requests where id=%s", (request,))
                )["cancelled"]
            require(not cancelled, "Cancelled.", 409)

    return ai.generate_json(
        system,
        prompt,
        ai.Keys(**keys, user_supplied=bool(personal)),
        validator,
        gemini_schema=schema,
        provider_order=order,
        models_by_provider=s["models"],
        guard=guard,
    )


@router.get("")
def overview(days: int = 7, u=Depends(admin)):
    with db(u) as c:
        s = settings(c)
        stats = one(
            c.execute(
                """select count(distinct owner) filter(where source!='test') as active_faculty,count(distinct request) as requests,count(*) as attempts,sum(cost) as estimated_spend,
   count(*) filter(where result!='ok') as failures,count(*) filter(where result='uncertain') as uncertain,round(avg(ms)) as latency_ms
   from attempts where at>=now()-%s*interval '1 day'""",
                (min(365, max(1, days)),),
            )
        )
        stats["remaining_today"] = max(0, s["globalQuota"] - usage(c, u, s)["volume"])
        return dict(
            settings=s,
            stats=stats,
            accounts=c.execute(
                "select id,email,role,active,deletion_requested from accounts order by email"
            ).fetchall(),
            credentials=c.execute(
                "select provider,suffix,enabled from credentials"
            ).fetchall(),
            history=[
                dict(version=row["version"], data={**defaults(), **row["data"]})
                for row in c.execute(
                    "select * from settings order by version desc limit 20"
                )
            ],
            reconciliation=c.execute(
                "select provider,source,model,count(*) as attempts,sum(cost) as cost,count(*) filter(where result='uncertain') as uncertain from attempts where at>=now()-%s*interval '1 day' group by provider,source,model",
                (min(365, max(1, days)),),
            ).fetchall(),
            audit=c.execute(
                "select * from audit order by at desc limit 100"
            ).fetchall(),
        )


@router.post("/{action}")
def change(action: str, b: dict, u=Depends(admin)):
    target = b.get("provider") if action in ("rotate", "test", "disable") else action
    require(
        action in ("rotate", "test", "disable", "access", "invite", "settings"),
        "Unknown operation.",
        404,
    )
    if action in ("rotate", "test", "disable"):
        require(target in PROVIDERS)
    try:
        if action in ("rotate", "test"):
            key = b.get("key", "").strip()
            require(10 <= len(key) <= 300, "Enter a complete key.", 422)

            def validate_test(d):
                if d.get("ok") is not True:
                    raise ai.ProviderError("bad_output")
                return d

            execute(
                u,
                "test",
                uuid.uuid4(),
                "Return JSON only.",
                'Reply with {"ok": true}',
                validate_test,
                test={target: key},
            )
        with db(u) as c:
            c.execute("select pg_advisory_xact_lock(112211)")
            require(account(c, u)["role"] == "admin")
            s = settings(c)
            if action == "invite":
                email = b["email"].lower().strip()
                require(
                    re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email),
                    "Check email.",
                    422,
                )
                target = email
                c.execute(
                    "insert into invitations(email) values(%s) on conflict do nothing",
                    (target,),
                )
            if action == "access":
                target = uuid.UUID(b["id"])
                require(
                    b["role"] in ("professor", "admin") and type(b["active"]) is bool
                )
                one(
                    c.execute(
                        "update accounts set role=%s,active=%s where id=%s returning id",
                        (b["role"], b["active"], target),
                    )
                )
                require(
                    c.execute(
                        "select 1 from accounts where active and role='admin'"
                    ).fetchone(),
                    "Keep at least one active administrator.",
                    409,
                )
            if action in ("settings", "rotate", "disable"):
                require(
                    s.pop("version") == b.get("version"),
                    "Reload the latest configuration.",
                    409,
                )
                if action == "settings":
                    s = b["data"]
                    validate(s)
                else:
                    enabled = action == "rotate"
                    c.execute(
                        """insert into credentials values(%s,%s,%s,%s) on conflict(provider) do update set encrypted=excluded.encrypted,suffix=excluded.suffix,enabled=excluded.enabled""",
                        (
                            target,
                            cipher().encrypt(key.encode()).decode()
                            if enabled
                            else None,
                            key[-4:] if enabled else "",
                            enabled,
                        ),
                    )
                c.execute("insert into settings(data) values(%s)", (Jsonb(s),))
            audit(c, u, action, target)
    except (KeyError, TypeError, ValueError, AttributeError):
        with db(u) as c:
            audit(c, u, action, action, "failed")
        require(False, "Check the submitted settings and retry.", 422)
    except Exception:
        with db(u) as c:
            audit(c, u, action, target, "failed")
        raise
    return {"ok": True}

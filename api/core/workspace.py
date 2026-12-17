import uuid, json
from fastapi import APIRouter, Depends
from .db import db, settings, require, Jsonb, one, professor, identity, elevated
from .checks import clean, findings
from .control import usage

router = APIRouter(prefix="/api")


@router.get("/me")
def me(u=Depends(identity)):
    if u.account["role"] == "admin":
        return dict(role="admin", verified=elevated(u))
    with db(u) as c:
        s = settings(c)
        return dict(
            role="professor",
            profile=u.account["profile"],
            policy={
                k: s[k]
                for k in (
                    "rule",
                    "mandatory",
                    "version",
                    "paused",
                    "personal",
                    "drafts",
                    "retention",
                    "deletion",
                    "backup",
                    "types",
                    "support",
                    "draftProviders",
                )
            },
        )


@router.patch("/me")
def profile(b: dict, u=Depends(professor)):
    with db(u) as c:
        if b.get("delete") is True:
            c.execute(
                "update accounts set deletion_requested=now() where id=%s", (u.id,)
            )
        else:
            c.execute(
                "update accounts set profile=%s where id=%s",
                (Jsonb({k: str(b.get(k, "")) for k in ("name", "preferences")}), u.id),
            )
    return {"ok": True}


@router.get("/me/export")
def export(u=Depends(professor)):
    with db(u) as c:
        return dict(
            account=u.account,
            **{
                t: c.execute(
                    "select * from " + t + " where owner=%s", (u.id,)
                ).fetchall()
                for t in (
                    "courses",
                    "course_versions",
                    "items",
                    "revisions",
                    "links",
                    "reviews",
                    "approvals",
                    "attempts",
                )
            },
        )


@router.get("/usage")
def limits(u=Depends(professor)):
    with db(u) as c:
        s = settings(c)
        return dict(
            used=usage(c, u, s)["used"], limit=s["quota"], timezone=s["timezone"]
        )


@router.get("/courses")
def courses(u=Depends(professor)):
    with db(u) as c:
        return c.execute(
            "select *, (select count(*) from items where course=courses.id) as dependencies from courses order by archived,data->>'name'"
        ).fetchall()


@router.post("/courses")
def course(b: dict, u=Depends(professor)):
    with db(u) as c:
        data = b["data"]
        require(
            isinstance(data, dict)
            and all(isinstance(v, str) for v in data.values())
            and not ({"student_draft", "draft_feedback"} & set(data))
            and all(str(data.get(k, "")).strip() for k in ("name", "term"))
            and len(json.dumps(data)) < 80000,
            "Provide a course name and term.",
            422,
        )
        if b.get("id"):
            r = c.execute(
                "update courses set rev=rev+1,data=%s,archived=%s where id=%s and rev=%s returning *",
                (Jsonb(data), bool(b.get("archived")), b["id"], b["rev"]),
            ).fetchone()
            require(r, "Course changed. Reload and compare.", 409)
        else:
            r = one(
                c.execute(
                    "insert into courses(owner,data) values(%s,%s) returning *",
                    (u.id, Jsonb(data)),
                )
            )
        c.execute(
            "insert into course_versions values(%s,%s,%s,%s)",
            (u.id, r["id"], r["rev"], Jsonb(data)),
        )
        templates = b.get("templates", [])
        require(
            not templates or not b.get("id"),
            "Choose a new offering for templates.",
            422,
        )
        for t in templates:
            old = current(c, t["id"], t["rev"])["data"]
            sections = [
                v
                for v in old["sections"]
                if "draft" not in v["id"] and "feedback" not in v["id"]
            ]
            if not sections:
                continue
            copy = clean(
                dict(
                    title=old["title"],
                    tool=old["tool"],
                    sections=sections,
                    snapshot={"rev": r["rev"], "data": data},
                    options={
                        "preferences": u.account["profile"].get("preferences", ""),
                        **data,
                    },
                )
            )
            new = one(
                c.execute(
                    "insert into items(owner,course,data) values(%s,%s,%s) returning *",
                    (u.id, r["id"], Jsonb(copy)),
                )
            )
            snapshot(c, new)
        return r


@router.delete("/courses/{cid}")
def detach(cid: uuid.UUID, rev: int, u=Depends(professor)):
    with db(u) as c:
        one(
            c.execute(
                "select id from courses where id=%s and rev=%s for update", (cid, rev)
            )
        )
        for x in c.execute(
            "update items set course=null,rev=rev+1,status=case when status='approved' then 'draft' else status end,updated=now() where course=%s returning *",
            (cid,),
        ).fetchall():
            snapshot(c, x)
        c.execute("delete from courses where id=%s", (cid,))
    return {"ok": True}


def snapshot(c, r):
    c.execute(
        "insert into revisions(owner,item,rev,data,course) values(%s,%s,%s,%s,%s)",
        (r["owner"], r["id"], r["rev"], Jsonb(r["data"]), r["course"]),
    )
    d = r["data"]
    if d.get("source"):
        one(
            c.execute(
                "select item from revisions where item=%s and rev=%s",
                (d["source"], d.get("source_rev")),
            )
        )
        c.execute(
            "insert into links values(%s,%s,%s,%s,%s)",
            (r["owner"], r["id"], r["rev"], d["source"], d["source_rev"]),
        )


def context(c, r):
    s = settings(c)
    course = (
        one(c.execute("select rev from courses where id=%s for share", (r["course"],)))[
            "rev"
        ]
        if r["course"]
        else None
    )
    source = r["data"].get("source")
    linked = (
        one(c.execute("select rev from items where id=%s for share", (source,)))["rev"]
        if source
        else None
    )
    return dict(course=course, source=linked, mandatory=s["mandatory"], rule=s["rule"])


@router.get("/materials")
def materials(q: str = "", status: str = "", offset: int = 0, u=Depends(professor)):
    with db(u) as c:
        rows = c.execute(
            """select i.id,i.course,i.rev,i.data->>'title' as title,i.data->>'tool' as tool,i.updated,i.status,
  i.data->>'legacy_course' as legacy_course,
  (i.data->'snapshot'->>'rev' is distinct from c.rev::text or i.data->>'source_rev' is distinct from src.rev::text) as stale
  from items i left join courses c on c.id=i.course left join items src on src.id::text=i.data->>'source'
  where (case when %s='' then i.status in ('draft','approved') else i.status=%s end)
  and concat_ws(' ',i.data->>'title',c.data->>'name',c.data->>'term',i.data->>'legacy_course',i.status) ilike %s
  order by i.updated desc,i.id limit 31 offset %s""",
            (status, status, "%" + q + "%", max(0, offset)),
        ).fetchall()
        return dict(materials=rows[:30], more=len(rows) > 30)


@router.get("/materials/{mid}")
def detail(mid: uuid.UUID, u=Depends(professor)):
    with db(u) as c:
        r = one(c.execute("select * from items where id=%s", (mid,)))
        rev = c.execute(
            "select * from reviews where item=%s order by at desc limit 1", (mid,)
        ).fetchone()
        if rev:
            rev["stale"] = rev["rev"] != r["rev"] or rev["context"] != context(c, r)
        r["review"] = rev
        return r


@router.get("/materials/{mid}/history")
def history(mid: uuid.UUID, u=Depends(professor)):
    with db(u) as c:
        return c.execute(
            "select r.*,a.at as approved from revisions r left join approvals a using(item,rev) where item=%s order by rev desc",
            (mid,),
        ).fetchall()


@router.post("/materials")
def create(b: dict, u=Depends(professor)):
    with db(u) as c:
        d = clean(b.get("data", b))
        r = one(
            c.execute(
                "insert into items(id,owner,course,data) values(%s,%s,%s,%s) returning *",
                (b.get("id") or uuid.uuid4(), u.id, b.get("course"), Jsonb(d)),
            )
        )
        snapshot(c, r)
        return r


def current(c, mid, rev):
    r = one(c.execute("select * from items where id=%s for update", (mid,)))
    require(r["rev"] == rev, "A newer version exists. Reload or save a copy.", 409)
    return r


@router.patch("/materials/{mid}")
def update(mid: uuid.UUID, b: dict, u=Depends(professor)):
    with db(u) as c:
        old = current(c, mid, b.get("rev"))
        status = b.get("status", "draft")
        require(status in ("draft", "archived", "trash"))
        data = clean(b["data"]) if "data" in b else old["data"]
        r = one(
            c.execute(
                "update items set data=%s,course=%s,status=%s,rev=rev+1,updated=now() where id=%s returning *",
                (Jsonb(data), b.get("course", old["course"]), status, mid),
            )
        )
        snapshot(c, r)
        return r


@router.post("/materials/{mid}/review")
def review(mid: uuid.UUID, b: dict, u=Depends(professor)):
    with db(u) as c:
        r = current(c, mid, b["rev"])
        ctx = context(c, r)
        issues = findings(r["data"], ctx)
        if ctx["source"] != r["data"].get("source_rev"):
            issues.append(
                dict(
                    kind="faculty",
                    field="brief",
                    message="Source changed. Compare with the linked revision.",
                )
            )
        advisory = b.get("advisory", [])
        for item in advisory:
            require(
                item.get("kind") in ("faculty", "suggestion")
                and item.get("quote")
                and any(
                    s["id"] == item.get("field")
                    and item["quote"]
                    in (
                        s.get("content")
                        or json.dumps(s.get("rubric"), ensure_ascii=False)
                    )
                    for s in r["data"]["sections"]
                ),
                "Check advisory evidence.",
                422,
            )
        issues.extend(
            advisory
            or [
                dict(
                    kind="missing",
                    field="brief",
                    message="AI alignment, clarity, workload and shortcut checks unavailable. Retry review.",
                )
            ]
        )
        return one(
            c.execute(
                "insert into reviews(owner,item,rev,context,findings) values(%s,%s,%s,%s,%s) returning *",
                (u.id, mid, r["rev"], Jsonb(ctx), Jsonb(issues)),
            )
        )


@router.post("/materials/{mid}/decision")
def decision(mid: uuid.UUID, b: dict, u=Depends(professor)):
    with db(u) as c:
        r = current(c, mid, b["rev"])
        # Serialize policy changes against the final approval check.
        if b.get("approve"):
            c.execute("select pg_advisory_xact_lock(112211)")
        ctx = context(c, r)
        v = one(
            c.execute(
                "select * from reviews where item=%s and rev=%s order by at desc limit 1",
                (mid, r["rev"]),
            )
        )
        require(
            str(v["id"]) == b["review"]
            and ctx == v["context"]
            and r["status"] == "draft",
            "Review this draft again before deciding.",
            409,
        )
        c.execute(
            "update reviews set decisions=%s where id=%s",
            (Jsonb(b["decisions"]), v["id"]),
        )
        if b.get("approve"):
            require(
                not any(i["kind"] == "error" for i in findings(r["data"], ctx)),
                "Resolve blocking errors first.",
                422,
            )
            require(
                b.get("ack") is True
                or not any(i["kind"] == "missing" for i in v["findings"]),
                "Acknowledge incomplete advisory checks.",
                422,
            )
            c.execute(
                "insert into approvals(owner,item,rev,review,ack) values(%s,%s,%s,%s,%s)",
                (u.id, mid, r["rev"], v["id"], bool(b.get("ack"))),
            )
            c.execute(
                "update items set status='approved',updated=now() where id=%s", (mid,)
            )
    return {"ok": True}

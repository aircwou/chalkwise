from decimal import Decimal
import re, json
from .db import require


def number(x):
    return Decimal(str(x)) if re.fullmatch(r"\d{1,9}(?:\.\d{1,6})?", str(x)) else None


def score(r):
    errors = []
    rows = r.get("criteria", [])
    mode = r.get("mode", "points")
    if not rows or any(
        not all(
            str(row.get(k, "")).strip()
            for k in ("name", "excellent", "good", "needs_work")
        )
        for row in rows
    ):
        errors.append("Complete all criteria and performance descriptions.")
    if not r.get("passing", "").strip():
        errors.append("State the passing rule.")
    if mode == "passfail":
        return errors
    target = number(r.get("target"))
    values = [number(row.get("points")) for row in rows]
    if (
        mode not in ("points", "percent", "letters")
        or not target
        or None in values
        or (mode == "percent" and target != 100)
    ):
        errors.append(
            "Enter valid nonnegative marks and a positive target. Percentages must total 100."
        )
        return errors
    total = sum(values)
    if total != target:
        errors.append(
            f"{total} of {target} allocated. {'Add' if target > total else 'Remove'} {abs(target - total)} points."
        )
    if mode == "letters" or r.get("bands"):
        edge = 0
        for line in r.get("bands", "").splitlines():
            try:
                name, lower, upper = line.split(",")
            except ValueError:
                edge = None
                break
            lo, hi = number(lower.strip()), number(upper.strip())
            if not name.strip() or lo != edge or hi is None or hi <= lo:
                edge = None
                break
            edge = hi
        if edge != target:
            errors.append(
                "Cover 0 through the target in order without gaps or overlaps."
            )
    return errors


def clean(data):
    require(
        isinstance(data, dict) and len(json.dumps(data)) < 390000,
        "Reduce the document size before saving.",
        413,
    )
    d = {
        k: v
        for k, v in data.items()
        if k
        in (
            "title",
            "sections",
            "tool",
            "legacy_course",
            "options",
            "source",
            "source_rev",
            "rubric_basis",
            "snapshot",
        )
    }
    require(
        isinstance(d.get("title"), str)
        and 0 < len(d["title"].strip()) <= 200
        and d.get("tool") in ("review", "assignment", "rubric", "prep", "policy"),
        "Provide a title and a valid material type.",
        422,
    )
    opts = d.get("options", {})
    require(
        isinstance(opts, dict) and all(isinstance(v, str) for v in opts.values()),
        "Check task options.",
        422,
    )
    sections = d.get("sections")
    require(
        isinstance(sections, list)
        and sections
        and all(
            isinstance(s, dict)
            and isinstance(s.get("id"), str)
            and isinstance(s.get("title", ""), str)
            for s in sections
        ),
        "Add a section.",
        422,
    )
    require(
        len({s.get("id") for s in sections}) == len(sections), "Duplicate section.", 422
    )
    for s in sections:
        require(
            isinstance(s.get("id"), str)
            and s["id"] not in ("student_draft", "draft_feedback")
            and s.get("kind") in ("text", "rubric"),
            "Individual drafts and feedback cannot be autosaved.",
            422,
        )
        if s["kind"] == "rubric":
            r = s.get("rubric")
            require(
                s["id"] == "rubric"
                and isinstance(r, dict)
                and isinstance(r.get("criteria"), list)
                and isinstance(r.get("passing", ""), str)
                and isinstance(r.get("bands", ""), str)
                and isinstance(r.get("levels", []), list)
                and (
                    "levels" not in r
                    or (
                        len(r["levels"]) == 3
                        and all(isinstance(x, str) for x in r["levels"])
                    )
                )
                and all(
                    isinstance(row, dict)
                    and all(isinstance(v, (int, float, str)) for v in row.values())
                    for row in r["criteria"]
                ),
                "Check the rubric structure.",
                422,
            )
        else:
            require(
                s["id"] != "rubric" and isinstance(s.get("content"), str),
                "Check the section text.",
                422,
            )
    require(
        not re.search(r'"(?:student_draft|draft_feedback)"\s*:', json.dumps(d)),
        "Remove private draft fields.",
        422,
    )
    return d


def findings(d, cfg):
    out = []

    def add(kind, field, message, quote="", fix=""):
        out.append(dict(kind=kind, field=field, message=message, quote=quote, fix=fix))

    parts = {s["id"]: s for s in d["sections"]}
    opts = d.get("options", {})
    brief = parts.get("brief", {}).get("content", "")
    rubric = parts.get("rubric")
    if not brief.strip() and not rubric:
        add("error", "brief", "Add a brief or structured rubric before approval.")
    if rubric:
        for error in score(rubric["rubric"]):
            add("error", "rubric", error)
        if d.get("rubric_basis") is not None and d["rubric_basis"] != brief:
            add(
                "faculty",
                "rubric",
                "Brief changed. Recheck alignment or recreate the rubric.",
            )
    else:
        add("missing", "rubric", "Scoring not checked. Attach a rubric.")
    if parts.get("external", {}).get("content", "").strip() and not rubric:
        add("error", "external", "Enter the imported scoring rows to verify the total.")
    if not opts.get("outcomes"):
        add("missing", "brief", "Alignment not checked. Add outcomes.")
    if cfg["mandatory"] and opts.get("rule") != cfg["mandatory"]:
        add("error", "rules", "Use the required AI rule: " + cfg["mandatory"])
    rules = parts.get("rules", {}).get("content", "")
    if cfg["mandatory"] and brief and cfg["mandatory"] not in rules.splitlines():
        add(
            "error",
            "rules",
            "Update student AI instructions to match the required rule.",
        )
    if rules and opts.get("rule") and opts["rule"] not in rules.splitlines():
        add(
            "faculty",
            "rules",
            "Check that your custom instructions match the selected AI use.",
            rules[:120],
        )
    for lock in opts.get("locks", "").splitlines():
        if lock.strip() and lock.strip() not in brief:
            add("error", "brief", "Restore locked wording or revise the lock.", lock)
    n, t, m = [number(opts.get(k)) for k in ("size", "oral", "minutes")]
    if n and t and m and n * t > m:
        add(
            "faculty",
            "brief",
            f"{n} × {t} minutes = {n * t} minutes in a {m}-minute class.",
            brief[:100],
            "Offer a short written explanation.",
        )
    return out

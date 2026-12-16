"""Chalkwise API — FastAPI app served by Vercel at /api/*.

Routes
  GET    /api/health            setup check (no sign-in)
  GET    /api/usage             today's creations vs the daily limit
  POST   /api/generate          run one of the four tools
  POST   /api/extract-text      read text from an uploaded .pdf / .docx / .txt
  POST   /api/export-docx       download a material as a Word file
  POST   /api/check-key         check a professor's own free key (Settings)
  GET    /api/materials         list "My Saved Materials"
  POST   /api/materials         save a material
  PATCH  /api/materials/{id}    edit a saved material
  DELETE /api/materials/{id}    delete a saved material
"""

from __future__ import annotations

import json
import logging
import os
import re
import sys
import uuid

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from fastapi import FastAPI, File, Header, Request, UploadFile  # noqa: E402
from fastapi.exceptions import RequestValidationError  # noqa: E402
from fastapi.responses import JSONResponse, Response  # noqa: E402
from pydantic import BaseModel, Field, StrictBool  # noqa: E402

from core import ai, config, documents, prompts, supabase  # noqa: E402
from core.errors import FriendlyError  # noqa: E402

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s %(message)s")
log = logging.getLogger("chalkwise")

app = FastAPI(title="Chalkwise API", docs_url=None, redoc_url=None, openapi_url=None)


# --------------------------------------------------------------------------- #
# Errors -> friendly JSON {"error": "...", "code": "..."}
# --------------------------------------------------------------------------- #

@app.exception_handler(FriendlyError)
async def friendly_error_handler(_: Request, exc: FriendlyError):
    return JSONResponse({"error": exc.message, "code": exc.code}, status_code=exc.status_code)


@app.exception_handler(RequestValidationError)
async def validation_error_handler(_: Request, exc: RequestValidationError):
    # Validation details include rejected inputs (including drafts and API keys).
    log.info("request validation failed")
    return JSONResponse(
        {"error": "Something in the form wasn't quite right. Please check it and try again.", "code": "invalid"},
        status_code=422,
    )


@app.exception_handler(Exception)
async def unexpected_error_handler(_: Request, exc: Exception):
    log.error("unexpected error type=%s", type(exc).__name__)
    return JSONResponse(
        {"error": "Something went wrong on our side. Please try again in a moment.", "code": "server_error"},
        status_code=500,
    )


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


# --------------------------------------------------------------------------- #
# Helpers
# --------------------------------------------------------------------------- #

_KEY_PATTERN = re.compile(r"^[A-Za-z0-9_\-\.]{10,200}$")


def _clean_user_key(value: str | None) -> str:
    value = (value or "").strip()
    return value if _KEY_PATTERN.match(value) else ""


def resolve_keys(gemini_header: str | None, groq_header: str | None) -> ai.Keys:
    user_gemini = _clean_user_key(gemini_header)
    user_groq = _clean_user_key(groq_header)
    if user_gemini or user_groq:
        # The professor's own keys come first; the shared keys stay as a backup.
        return ai.Keys(
            gemini=user_gemini or config.gemini_server_key(),
            groq=user_groq or config.groq_server_key(),
            user_supplied=True,
        )
    return ai.Keys(gemini=config.gemini_server_key(), groq=config.groq_server_key(), user_supplied=False)


def _validate_sections(sections) -> list[dict]:
    if not isinstance(sections, list) or not sections or len(sections) > 12:
        raise FriendlyError("There is nothing to save yet.", 400, "empty_material")
    cleaned = []
    for section in sections:
        if not isinstance(section, dict):
            raise FriendlyError("This material looks damaged. Please create it again.", 400, "bad_sections")
        kind = section.get("kind")
        item = {
            "id": str(section.get("id") or uuid.uuid4().hex[:8])[:40],
            "title": str(section.get("title") or "Section")[:200],
            "kind": "rubric" if kind == "rubric" else "text",
        }
        if item["kind"] == "rubric":
            rubric = section.get("rubric") or {}
            criteria = rubric.get("criteria") if isinstance(rubric, dict) else None
            if not isinstance(criteria, list):
                raise FriendlyError("This rubric looks damaged. Please create it again.", 400, "bad_rubric")
            item["rubric"] = {
                "points_label": str(rubric.get("points_label") or "Points")[:40],
                "total": str(rubric.get("total") or "")[:200],
                "criteria": [
                    {k: str((row or {}).get(k) or "")[:2000] for k in ("name", "excellent", "good", "needs_work", "points")}
                    for row in criteria[:12]
                ],
            }
        else:
            item["content"] = str(section.get("content") or "")[:60_000]
        cleaned.append(item)
    if len(json.dumps(cleaned)) > config.MAX_SAVED_BYTES:
        raise FriendlyError("This material is too long to save. Please shorten it a little.", 413, "too_large")
    return cleaned


def _valid_id(material_id: str) -> str:
    try:
        return str(uuid.UUID(material_id))
    except ValueError as exc:
        raise FriendlyError("We couldn't find that material.", 404, "not_found") from exc


# --------------------------------------------------------------------------- #
# Routes
# --------------------------------------------------------------------------- #

@app.get("/api/health")
def health():
    return {
        "ok": True,
        "app": config.APP_NAME,
        "sign_in_ready": config.supabase_configured(),
        "writing_assistant_ready": bool(config.gemini_server_key() or config.groq_server_key()),
        "backup_assistant_ready": bool(config.gemini_server_key() and config.groq_server_key()),
        "daily_limit": config.daily_generation_limit(),
        "max_upload_mb": config.max_upload_bytes() // (1024 * 1024),
    }


@app.get("/api/usage")
def usage(authorization: str | None = Header(default=None)):
    user = supabase.verify_user(authorization)
    return {"used": supabase.usage_today(user), "limit": config.daily_generation_limit()}


class GenerateRequest(BaseModel):
    tool: str = Field(max_length=40)
    inputs: dict
    draft_privacy_acknowledged: StrictBool = False


@app.post("/api/generate")
def generate(
    body: GenerateRequest,
    authorization: str | None = Header(default=None),
    x_gemini_key: str | None = Header(default=None),
    x_groq_key: str | None = Header(default=None),
):
    user = supabase.verify_user(authorization)
    draft = prompts.clean_text(body.inputs.get("student_draft"), "Student draft", required=False)
    if draft and not body.draft_privacy_acknowledged:
        raise FriendlyError(
            "Submitted student draft text, including text from uploads, is sent to the configured "
            "AI provider and may be retained by that provider. Automatic fallback may send it to "
            "another configured provider (Google Gemini or Groq). Remove identifying or confidential "
            "information, then acknowledge this notice before continuing.",
            400,
            "draft_privacy_required",
        )
    plan = prompts.build_plan(body.tool, body.inputs)
    keys = resolve_keys(x_gemini_key, x_groq_key)

    limit = config.daily_generation_limit()
    if not keys.user_supplied and limit > 0 and supabase.usage_today(user) >= limit:
        raise FriendlyError(
            f"You've reached today's limit of {limit} free creations. It resets at midnight (UTC). "
            "To keep going today, add your own free key in Settings — it takes about 5 minutes.",
            429,
            "daily_limit",
        )

    result = ai.generate_json(plan.system, plan.user, keys, plan.validate, gemini_schema=plan.gemini_schema)
    if not keys.user_supplied:
        supabase.record_generation(user)

    return {
        "tool": body.tool,
        "title": plan.default_title(result.data),
        "course_name": prompts.course_label(body.inputs),
        "sections": plan.to_sections(result.data),
        "meta": {"provider": result.provider, "model": result.model, "attempts": len(result.attempts)},
    }


@app.post("/api/extract-text")
async def extract_text(file: UploadFile = File(...), authorization: str | None = Header(default=None)):
    supabase.verify_user(authorization)
    data = await file.read(config.max_upload_bytes() + 1)
    return documents.extract_text(file.filename or "", data)


class ExportRequest(BaseModel):
    title: str = Field(default="Chalkwise material", max_length=300)
    course_name: str = Field(default="", max_length=300)
    sections: list


@app.post("/api/export-docx")
def export_docx(body: ExportRequest, authorization: str | None = Header(default=None)):
    supabase.verify_user(authorization)
    sections = _validate_sections(body.sections)
    content = documents.build_docx({"title": body.title, "course_name": body.course_name, "sections": sections})
    filename = documents.safe_filename(body.title)
    return Response(
        content=content,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


class CheckKeyRequest(BaseModel):
    provider: str = Field(max_length=10)
    key: str = Field(max_length=300)


@app.post("/api/check-key")
def check_key(body: CheckKeyRequest, authorization: str | None = Header(default=None)):
    supabase.verify_user(authorization)
    key = _clean_user_key(body.key)
    if body.provider not in ("gemini", "groq") or not key:
        raise FriendlyError("That doesn't look like a complete key. Please copy it again.", 400, "bad_key")
    keys = ai.Keys(gemini=key if body.provider == "gemini" else "", groq=key if body.provider == "groq" else "", user_supplied=True)

    def validate(data: dict) -> dict:
        if data.get("ok") is not True:
            raise ai.ProviderError("bad_output", "unexpected test reply")
        return data

    result = ai.generate_json(
        'Reply with the JSON object {"ok": true} and nothing else.',
        'Reply with {"ok": true}',
        keys,
        validate,
        provider_order=[body.provider],
    )
    return {"ok": True, "model": result.model}


# ---- Saved materials --------------------------------------------------------

class MaterialCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    course_name: str = Field(min_length=1, max_length=160)
    tool: str = Field(max_length=40)
    inputs: dict = Field(default_factory=dict)
    sections: list


class MaterialUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    course_name: str | None = Field(default=None, min_length=1, max_length=160)
    sections: list | None = None


@app.get("/api/materials")
def materials_list(authorization: str | None = Header(default=None)):
    user = supabase.verify_user(authorization)
    return {"materials": supabase.list_materials(user)}


@app.post("/api/materials")
def materials_create(body: MaterialCreate, authorization: str | None = Header(default=None)):
    user = supabase.verify_user(authorization)
    if body.tool not in prompts.TOOLS:
        raise FriendlyError("Unknown tool.", 400, "unknown_tool")
    inputs = {
        k: (v[:20_000] if isinstance(v, str) else v)
        for k, v in list(body.inputs.items())[:20]
        if k not in ("student_draft", "draft_privacy_acknowledged")
    }
    record = {
        "title": body.title.strip(),
        "course_name": body.course_name.strip(),
        "tool": body.tool,
        "inputs": inputs,
        "sections": _validate_sections(body.sections),
    }
    return {"material": supabase.create_material(user, record)}


@app.patch("/api/materials/{material_id}")
def materials_update(material_id: str, body: MaterialUpdate, authorization: str | None = Header(default=None)):
    user = supabase.verify_user(authorization)
    changes: dict = {}
    if body.title is not None:
        changes["title"] = body.title.strip()
    if body.course_name is not None:
        changes["course_name"] = body.course_name.strip()
    if body.sections is not None:
        changes["sections"] = _validate_sections(body.sections)
    if not changes:
        raise FriendlyError("There were no changes to save.", 400, "no_changes")
    return {"material": supabase.update_material(user, _valid_id(material_id), changes)}


@app.delete("/api/materials/{material_id}")
def materials_delete(material_id: str, authorization: str | None = Header(default=None)):
    user = supabase.verify_user(authorization)
    supabase.delete_material(user, _valid_id(material_id))
    return {"ok": True}

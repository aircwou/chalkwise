"""Calls the free AI services with automatic fallback.

Order of attempts (configurable with PROVIDER_ORDER, GEMINI_MODELS, GROQ_MODELS):
  Gemini model 1 -> Gemini model 2 -> ... -> Groq model 1 -> Groq model 2 ...

A model is skipped when it is busy (rate limited), retired, slow, or returns an
answer that is not in the expected shape. Attempts share a time budget; transport
timeouts are not a hard wall-clock deadline for the entire HTTP request.
"""

from __future__ import annotations

import json
from contextlib import nullcontext
from contextvars import ContextVar

import logging
import re
import time
from dataclasses import dataclass, field
from typing import Callable

import httpx

from . import config
from .errors import FriendlyError

governed = ContextVar("governed", default=False)
log = logging.getLogger("chalkwise.ai")

GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"


class ProviderError(Exception):
    """kind: rate_limit | timeout | auth | not_found | bad_output | unavailable | other"""

    def __init__(self, kind: str, detail: str = ""):
        super().__init__(f"{kind}: {detail}")
        self.kind = kind
        self.detail = detail[:500]


@dataclass
class Keys:
    gemini: str = ""
    groq: str = ""
    user_supplied: bool = False


@dataclass
class Attempt:
    provider: str
    model: str
    outcome: str
    seconds: float


@dataclass
class Result:
    data: dict
    provider: str
    model: str
    attempts: list[Attempt] = field(default_factory=list)


# --------------------------------------------------------------------------- #
# JSON extraction
# --------------------------------------------------------------------------- #

_FENCE = re.compile(r"^```(?:json)?\s*|\s*```$", re.IGNORECASE)


def extract_json(text: str) -> dict:
    """Parse a JSON object from a model reply, tolerating code fences or
    a sentence before/after the object."""
    if not isinstance(text, str) or not text.strip():
        raise ProviderError("bad_output", "empty reply")
    cleaned = _FENCE.sub("", text.strip())
    try:
        value = json.loads(cleaned)
    except json.JSONDecodeError:
        start, end = cleaned.find("{"), cleaned.rfind("}")
        if start == -1 or end <= start:
            raise ProviderError("bad_output", "no JSON object in reply")
        try:
            value = json.loads(cleaned[start : end + 1])
        except json.JSONDecodeError as exc:
            raise ProviderError("bad_output", f"invalid JSON: {exc}") from exc
    if not isinstance(value, dict):
        raise ProviderError("bad_output", "reply was not a JSON object")
    return value


# --------------------------------------------------------------------------- #
# Gemini (google-genai SDK)
# --------------------------------------------------------------------------- #


def _classify_status(status: int, message: str) -> str:
    # Explicit HTTP status takes precedence over words echoed from user content.
    known = {
        401: "auth",
        403: "auth",
        404: "not_found",
        429: "rate_limit",
        500: "unavailable",
        502: "unavailable",
        503: "unavailable",
        504: "unavailable",
    }
    if status in known:
        return known[status]
    msg = message.lower()
    if (
        status == 429
        or "resource_exhausted" in msg
        or "quota" in msg
        or "rate limit" in msg
    ):
        return "rate_limit"
    if (
        status in (401, 403)
        or "api key not valid" in msg
        or "permission" in msg
        or "invalid api key" in msg
    ):
        return "auth"
    if (
        status == 404
        or "not found" in msg
        or "decommissioned" in msg
        or "model_not_found" in msg
        or "no longer available" in msg
    ):
        return "not_found"
    if status in (500, 502, 503, 504) or "overloaded" in msg or "unavailable" in msg:
        return "unavailable"
    return "other"


def call_gemini(
    api_key: str,
    model: str,
    system: str,
    user: str,
    timeout_s: float,
    *,
    response_schema: dict | None = None,
) -> str:
    from google import genai
    from google.genai import errors as genai_errors
    from google.genai import types

    deadline = time.monotonic() + timeout_s
    client = genai.Client(
        api_key=api_key,
        http_options=types.HttpOptions(
            timeout=int(timeout_s * 1000),
            retry_options=types.HttpRetryOptions(attempts=1),
        ),
    )

    def build_config(with_thinking: bool) -> types.GenerateContentConfig:
        kwargs = dict(
            http_options=types.HttpOptions(
                timeout=max(1, int(_remaining(deadline) * 1000))
            ),
            system_instruction=system,
            response_mime_type="application/json",
            temperature=0.6,
            max_output_tokens=12000,
        )
        if response_schema is not None:
            kwargs["response_json_schema"] = response_schema
        if with_thinking:
            # Keep "thinking" short so answers come back quickly.
            if model.startswith("gemini-3"):
                kwargs["thinking_config"] = types.ThinkingConfig(thinking_level="low")
            elif model.startswith("gemini-2.5-flash"):
                kwargs["thinking_config"] = types.ThinkingConfig(thinking_budget=0)
        return types.GenerateContentConfig(**kwargs)

    def run(with_thinking: bool) -> str:
        response = client.models.generate_content(
            model=model, contents=user, config=build_config(with_thinking)
        )
        text = getattr(response, "text", None)
        if not text:
            raise ProviderError("bad_output", "empty reply from Gemini")
        return text

    try:
        try:
            return run(with_thinking=True)
        except genai_errors.ClientError as exc:
            # Some models reject a thinking setting; retry once without it.
            if (
                not governed.get()
                and exc.code == 400
                and model.startswith(("gemini-3", "gemini-2.5-flash"))
                and "think" in str(exc).lower()
            ):
                return run(with_thinking=False)
            raise
    except ProviderError:
        raise
    except genai_errors.APIError as exc:
        raise ProviderError(
            _classify_status(int(exc.code or 0), str(exc)), str(exc)
        ) from exc
    except httpx.TimeoutException as exc:
        raise ProviderError("timeout", str(exc)) from exc
    except Exception as exc:  # network errors and anything unexpected
        message = str(exc)
        # SDK versions may use httpx2; its timeout exceptions need not have a message.
        if (
            "timeout" in type(exc).__name__.lower()
            or "timed out" in message.lower()
            or "timeout" in message.lower()
        ):
            raise ProviderError("timeout", message) from exc
        raise ProviderError("other", f"{type(exc).__name__}: {message}") from exc
    finally:
        try:
            client.close()
        except Exception as exc:
            log.warning("Gemini client cleanup failed type=%s", type(exc).__name__)


# --------------------------------------------------------------------------- #
# Groq (OpenAI-compatible HTTP API, called with httpx to keep the bundle small)
# --------------------------------------------------------------------------- #


def call_groq(
    api_key: str, model: str, system: str, user: str, timeout_s: float
) -> str:
    deadline = time.monotonic() + timeout_s
    payload: dict = {
        "model": model,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
        "temperature": 0.6,
        "max_completion_tokens": 8000,
        "response_format": {"type": "json_object"},
    }
    if model.startswith("openai/gpt-oss"):
        payload["reasoning_effort"] = "low"

    headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}

    def post(body: dict) -> httpx.Response:
        return httpx.post(
            GROQ_URL, json=body, headers=headers, timeout=_remaining(deadline)
        )

    try:
        response = post(payload)
        if not governed.get() and _json_mode_rejected(response):
            # JSON mode can fail validation on long answers; retry in plain mode
            # (the prompt still asks for JSON and we parse it ourselves).
            payload.pop("response_format")
            response = post(payload)
    except httpx.TimeoutException as exc:
        raise ProviderError("timeout", str(exc)) from exc
    except httpx.HTTPError as exc:
        raise ProviderError("unavailable", str(exc)) from exc

    if response.status_code != 200:
        raise ProviderError(
            _classify_status(response.status_code, response.text), response.text
        )

    try:
        text = response.json()["choices"][0]["message"]["content"]
    except (KeyError, IndexError, ValueError, TypeError) as exc:
        raise ProviderError("bad_output", "unexpected reply shape from Groq") from exc
    if not isinstance(text, str) or not text.strip():
        raise ProviderError("bad_output", "empty reply from Groq")
    return text


def _remaining(deadline: float) -> float:
    remaining = deadline - time.monotonic()
    if remaining <= 0:
        raise ProviderError("timeout", "attempt budget exhausted")
    return remaining


def _json_mode_rejected(response: httpx.Response) -> bool:
    """Retry only JSON-mode failures, not arbitrary errors echoing the prompt."""
    if response.status_code != 400:
        return False
    try:
        error = response.json().get("error", {})
        if not isinstance(error, dict):
            return False
        message = str(error.get("message", "")).lower()
        return error.get("code") == "json_validate_failed" or (
            "response_format" in message
            and any(word in message for word in ("not supported", "unsupported"))
        )
    except (ValueError, AttributeError):
        return False


CALLERS = {
    "gemini": call_gemini,
    "groq": call_groq,
}


# --------------------------------------------------------------------------- #
# Fallback chain
# --------------------------------------------------------------------------- #


def generate_json(
    system: str,
    user: str,
    keys: Keys,
    validate: Callable[[dict], dict],
    *,
    guard=None,
    models_by_provider=None,
    provider_order: list[str] | None = None,
    gemini_schema: dict | None = None,
) -> Result:
    """Return validated JSON from the first model that succeeds."""
    started = time.monotonic()
    budget = config.total_time_budget_seconds()
    attempts: list[Attempt] = []

    plan: list[tuple[str, str, str]] = []
    seen: set[tuple[str, str]] = set()
    for provider in (
        config.provider_order() if provider_order is None else provider_order
    ):
        key = keys.gemini if provider == "gemini" else keys.groq
        if not key:
            continue
        models = (
            config.gemini_models() if provider == "gemini" else config.groq_models()
        )
        for model in (models_by_provider or {}).get(provider, models):
            if (provider, model) not in seen:
                seen.add((provider, model))
                plan.append((provider, model, key))

    if not plan:
        raise FriendlyError(
            "No eligible model is configured. Contact support or continue editing.",
            status_code=503,
            code="no_ai_key",
        )

    skip_provider: set[str] = set()
    for provider, model, key in plan:
        if provider in skip_provider:
            continue
        remaining = budget - (time.monotonic() - started)
        if remaining < 8:
            break
        timeout_s = min(config.per_call_timeout_seconds(), remaining - 2)
        if timeout_s <= 0:
            break
        t0 = time.monotonic()
        stage = "provider"
        try:
            options = (
                {"response_schema": gemini_schema}
                if provider == "gemini" and gemini_schema is not None
                else {}
            )
            with guard(provider, model) if guard else nullcontext():
                if time.monotonic() - started >= budget:
                    raise ProviderError("timeout")
                text = CALLERS[provider](
                    key,
                    model,
                    system,
                    user,
                    min(timeout_s, max(0.01, budget - (time.monotonic() - started))),
                    **options,
                )
                if time.monotonic() - started >= budget:
                    raise ProviderError("timeout")
                stage = "json"
                data = extract_json(text)
                stage = "validation"
                data = validate(data)
            attempts.append(
                Attempt(provider, model, "ok", round(time.monotonic() - t0, 2))
            )
            log.info(
                "generation ok provider=%s model=%s attempts=%s",
                provider,
                model,
                len(attempts),
            )
            return Result(data=data, provider=provider, model=model, attempts=attempts)
        except ProviderError as exc:
            attempts.append(
                Attempt(provider, model, exc.kind, round(time.monotonic() - t0, 2))
            )
            # Provider errors can echo prompts, drafts, keys or generated text.
            log.warning(
                "provider=%s model=%s failed kind=%s stage=%s",
                provider,
                model,
                exc.kind,
                stage,
            )
            if exc.kind == "auth":
                # A bad key fails for every model of that provider.
                skip_provider.add(provider)
            if exc.kind == "timeout":
                # A slow provider is likely slow for its next model too.
                skip_provider.add(provider)

    kinds = {a.outcome for a in attempts}
    if kinds and kinds <= {"auth"}:
        message = (
            "The AI key doesn't seem to be working. If you added your own key in "
            "Settings, please check it there."
            if keys.user_supplied
            else "The AI service rejected Chalkwise's key. Please tell the person who installed Chalkwise."
        )
        raise FriendlyError(message, status_code=502, code="ai_auth")
    if "rate_limit" in kinds:
        raise FriendlyError(
            "The free writing assistants are very busy right now. Please wait about a "
            "minute and press the button again. Your information is still filled in.",
            status_code=429,
            code="ai_busy",
        )
    if kinds and kinds <= {"unavailable", "timeout"}:
        raise FriendlyError(
            "The configured AI service is unavailable or took too long to respond. "
            "Please try again later. Your information is still filled in.",
            status_code=503,
            code="ai_unavailable",
        )
    raise FriendlyError(
        "We couldn't finish this one. Please try again later. If this keeps happening, "
        "ask the person who installed Chalkwise to check the AI service logs. "
        "Your information is still filled in.",
        status_code=502,
        code="ai_failed",
    )

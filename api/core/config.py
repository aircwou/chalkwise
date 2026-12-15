"""Runtime settings, read from environment variables.

Values are read on every call (not cached at import) so a redeploy with new
environment variables, or a test that changes them, takes effect immediately.
"""

import os


def env(name: str, default: str = "") -> str:
    value = os.environ.get(name)
    if value is None:
        return default
    return value.strip()


def env_list(name: str, default: str) -> list[str]:
    return [item.strip() for item in env(name, default).split(",") if item.strip()]


def env_int(name: str, default: int) -> int:
    try:
        return int(env(name, str(default)))
    except ValueError:
        return default


def env_float(name: str, default: float) -> float:
    try:
        return float(env(name, str(default)))
    except ValueError:
        return default


# ---- AI providers -----------------------------------------------------------

def gemini_server_key() -> str:
    return env("GEMINI_API_KEY")


def groq_server_key() -> str:
    return env("GROQ_API_KEY")


def gemini_models() -> list[str]:
    # Tried in order. A model that is retired, not on the free tier, or rate
    # limited is skipped automatically and the next one is used.
    return env_list("GEMINI_MODELS", "gemini-3.5-flash,gemini-3.5-flash-lite,gemini-2.5-flash")


def groq_models() -> list[str]:
    return env_list("GROQ_MODELS", "openai/gpt-oss-120b,qwen/qwen3.6-27b")


def provider_order() -> list[str]:
    order = [p.lower() for p in env_list("PROVIDER_ORDER", "gemini,groq")]
    return [p for p in order if p in ("gemini", "groq")] or ["gemini", "groq"]


def total_time_budget_seconds() -> float:
    # AI attempt budget; auth, persistence and transport overhead are separate.
    return env_float("AI_TOTAL_TIME_BUDGET_SECONDS", 55.0)


def per_call_timeout_seconds() -> float:
    return env_float("AI_PER_CALL_TIMEOUT_SECONDS", 40.0)


# ---- Supabase -----------------------------------------------------------------

def supabase_url() -> str:
    return (env("SUPABASE_URL") or env("NEXT_PUBLIC_SUPABASE_URL")).rstrip("/")


def supabase_anon_key() -> str:
    return (
        env("SUPABASE_ANON_KEY")
        or env("NEXT_PUBLIC_SUPABASE_ANON_KEY")
        or env("SUPABASE_PUBLISHABLE_KEY")
        or env("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY")
    )


def supabase_configured() -> bool:
    return bool(supabase_url() and supabase_anon_key())


# ---- Limits -------------------------------------------------------------------

def daily_generation_limit() -> int:
    # Per professor, per day, when the shared (server) keys are used.
    # Professors who add their own free key in Settings are not limited.
    return env_int("DAILY_GENERATION_LIMIT", 25)


def max_upload_bytes() -> int:
    # Vercel rejects request bodies above 4.5 MB, so stay under that.
    return env_int("MAX_UPLOAD_MB", 4) * 1024 * 1024


MAX_EXTRACTED_CHARS = 25_000
MAX_PDF_PAGES = 80
MAX_FIELD_CHARS = 20_000
MAX_SAVED_BYTES = 400_000
APP_NAME = "Chalkwise"

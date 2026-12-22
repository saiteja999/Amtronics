import os

from sqlalchemy.orm import Session

from app.models import AppSetting


def get_setting(db: Session, key: str, default: str = "") -> str:
    row = db.get(AppSetting, key)
    if row and row.value:
        return row.value
    return default


def set_setting(db: Session, key: str, value: str) -> None:
    row = db.get(AppSetting, key)
    if row:
        row.value = value
    else:
        db.add(AppSetting(key=key, value=value))
    db.commit()


def calendar_token(db: Session) -> str:
    return get_setting(db, "google_calendar_access_token") or os.getenv(
        "GOOGLE_CALENDAR_ACCESS_TOKEN", ""
    ).strip()


def calendar_mcp_url() -> str:
    return os.getenv(
        "GOOGLE_CALENDAR_MCP_URL", "https://calendarmcp.googleapis.com/mcp/v1"
    ).strip()


def timezone_name() -> str:
    return os.getenv("DEFAULT_TIMEZONE", "America/Toronto").strip() or "America/Toronto"


def llm_api_key() -> str:
    return (os.getenv("OPENAI_API_KEY") or os.getenv("GROQ_API_KEY") or "").strip()


def llm_base_url() -> str:
    if os.getenv("OPENAI_API_KEY") and not os.getenv("GROQ_API_KEY"):
        return os.getenv("LLM_BASE_URL", "https://api.openai.com/v1").rstrip("/")
    return os.getenv("LLM_BASE_URL", "https://api.groq.com/openai/v1").rstrip("/")


def llm_model() -> str:
    if os.getenv("OPENAI_API_KEY") and not os.getenv("GROQ_API_KEY"):
        return os.getenv("LLM_MODEL", "gpt-4o-mini")
    return os.getenv("LLM_MODEL", "openai/gpt-oss-20b")

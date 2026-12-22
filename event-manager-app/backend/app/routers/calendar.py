from datetime import datetime

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.db import get_db
from app.schemas import CalendarTokenRequest, SettingsOut
from app.services import calendar_mcp
from app.services.settings_store import (
    calendar_mcp_url,
    llm_api_key,
    set_setting,
    timezone_name,
)
from app.services.whatsapp import whatsapp_provider

router = APIRouter(prefix="/api", tags=["calendar"])


@router.get("/status", response_model=SettingsOut)
def status(db: Session = Depends(get_db)):
    return SettingsOut(
        llm_configured=bool(llm_api_key()),
        calendar_mcp_connected=calendar_mcp.mcp_connected(db),
        calendar_mcp_url=calendar_mcp_url(),
        whatsapp_provider=whatsapp_provider(),
        timezone=timezone_name(),
    )


@router.post("/calendar/token")
def save_calendar_token(payload: CalendarTokenRequest, db: Session = Depends(get_db)):
    set_setting(db, "google_calendar_access_token", payload.access_token.strip())
    return {"calendar_mcp_connected": calendar_mcp.mcp_connected(db)}


@router.get("/calendar/events")
def calendar_events(
    start: str | None = Query(default=None),
    end: str | None = Query(default=None),
    db: Session = Depends(get_db),
):
    start_dt = datetime.fromisoformat(start) if start else None
    end_dt = datetime.fromisoformat(end) if end else None
    return calendar_mcp.list_calendar_events(db, start_dt, end_dt)


@router.get("/calendar/search")
def search_calendar(q: str = Query(default=""), db: Session = Depends(get_db)):
    return calendar_mcp.search_calendar_events(db, q)


@router.get("/calendar/free-slots")
def free_slots(
    day: str = Query(...),
    duration_minutes: int = Query(default=60),
    db: Session = Depends(get_db),
):
    return calendar_mcp.suggest_free_slots(
        db, datetime.fromisoformat(day), duration_minutes=duration_minutes
    )


@router.post("/calendar/respond")
def respond(event_id: str, response: str, db: Session = Depends(get_db)):
    return calendar_mcp.respond_to_invite(db, event_id, response)

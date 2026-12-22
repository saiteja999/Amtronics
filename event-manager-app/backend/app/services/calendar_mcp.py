"""Google Calendar MCP client with a local fallback.

When GOOGLE_CALENDAR_ACCESS_TOKEN (or a token saved in settings) is present,
calls go to https://calendarmcp.googleapis.com/mcp/v1 using JSON-RPC tools/call.
Without a token, the same operations run against the local SQLite calendar so
the rest of the app stays usable.
"""

from __future__ import annotations

import json
from datetime import datetime, timedelta
from typing import Any

import httpx
from sqlalchemy.orm import Session

from app.models import Event
from app.services.settings_store import calendar_mcp_url, calendar_token, timezone_name


def mcp_connected(db: Session) -> bool:
    return bool(calendar_token(db))


def _parse_mcp_payload(text: str) -> dict[str, Any]:
    text = text.strip()
    if not text:
        return {}
    if text.startswith("{"):
        return json.loads(text)
    # Some MCP servers return SSE: data: {...}
    for line in text.splitlines():
        if line.startswith("data:"):
            payload = line[5:].strip()
            if payload and payload != "[DONE]":
                return json.loads(payload)
    return {"raw": text}


def call_mcp_tool(db: Session, name: str, arguments: dict[str, Any]) -> dict[str, Any]:
    token = calendar_token(db)
    if not token:
        raise RuntimeError("Google Calendar MCP is not connected. Add an access token in Settings.")

    body = {
        "jsonrpc": "2.0",
        "id": 1,
        "method": "tools/call",
        "params": {"name": name, "arguments": arguments},
    }
    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
        "Accept": "application/json, text/event-stream",
    }
    with httpx.Client(timeout=30.0) as client:
        response = client.post(calendar_mcp_url(), headers=headers, json=body)
    if response.status_code >= 400:
        raise RuntimeError(f"Calendar MCP HTTP {response.status_code}: {response.text[:500]}")

    payload = _parse_mcp_payload(response.text)
    if payload.get("error"):
        raise RuntimeError(str(payload["error"]))
    result = payload.get("result", payload)
    return result if isinstance(result, dict) else {"result": result}


def _attendee_emails(attendees: str) -> list[str]:
    return [part.strip() for part in (attendees or "").split(",") if part.strip() and "@" in part]


def _mcp_create_args(event: Event) -> dict[str, Any]:
    emails = _attendee_emails(event.attendees)
    args: dict[str, Any] = {
        "summary": event.title,
        "description": event.description or "",
        "location": event.location or "",
        "startTime": event.start_time.strftime("%Y-%m-%dT%H:%M:%S"),
        "endTime": event.end_time.strftime("%Y-%m-%dT%H:%M:%S"),
        "timeZone": timezone_name(),
        "calendarId": "primary",
    }
    if emails:
        args["attendees"] = [{"email": email} for email in emails]
        args["notificationLevel"] = "ALL"
    return args


def _extract_event_id(result: dict[str, Any]) -> str | None:
    for key in ("id", "eventId", "event_id"):
        if result.get(key):
            return str(result[key])
    content = result.get("content")
    if isinstance(content, list):
        for item in content:
            text = item.get("text") if isinstance(item, dict) else None
            if not text:
                continue
            try:
                parsed = json.loads(text)
                if isinstance(parsed, dict):
                    found = _extract_event_id(parsed)
                    if found:
                        return found
            except json.JSONDecodeError:
                continue
    structured = result.get("structuredContent")
    if isinstance(structured, dict):
        return _extract_event_id(structured)
    return None


def sync_create_event(db: Session, event: Event) -> Event:
    if not mcp_connected(db):
        event.calendar_sync_status = "local"
        db.commit()
        db.refresh(event)
        return event
    try:
        result = call_mcp_tool(db, "create_event", _mcp_create_args(event))
        event.calendar_event_id = _extract_event_id(result)
        event.calendar_sync_status = "synced" if event.calendar_event_id else "synced"
        if _attendee_emails(event.attendees):
            event.calendar_sync_status = "invites_sent"
    except Exception as exc:  # noqa: BLE001
        event.calendar_sync_status = f"sync_failed: {exc}"[:200]
    db.commit()
    db.refresh(event)
    return event


def sync_update_event(db: Session, event: Event) -> Event:
    if not mcp_connected(db) or not event.calendar_event_id:
        return sync_create_event(db, event) if mcp_connected(db) else event
    try:
        args = _mcp_create_args(event)
        args["eventId"] = event.calendar_event_id
        call_mcp_tool(db, "update_event", args)
        event.calendar_sync_status = "synced"
    except Exception as exc:  # noqa: BLE001
        event.calendar_sync_status = f"sync_failed: {exc}"[:200]
    db.commit()
    db.refresh(event)
    return event


def sync_delete_event(db: Session, event: Event) -> None:
    if mcp_connected(db) and event.calendar_event_id:
        try:
            call_mcp_tool(
                db,
                "delete_event",
                {"eventId": event.calendar_event_id, "calendarId": "primary"},
            )
        except Exception:
            pass


def list_calendar_events(db: Session, start: datetime | None = None, end: datetime | None = None) -> dict[str, Any]:
    if mcp_connected(db):
        args: dict[str, Any] = {"calendarId": "primary"}
        if start:
            args["startTime"] = start.strftime("%Y-%m-%dT%H:%M:%S")
        if end:
            args["endTime"] = end.strftime("%Y-%m-%dT%H:%M:%S")
        try:
            return {"source": "google_calendar_mcp", "result": call_mcp_tool(db, "list_events", args)}
        except Exception as exc:  # noqa: BLE001
            return {"source": "google_calendar_mcp", "error": str(exc)}

    query = db.query(Event).order_by(Event.start_time.asc())
    if start:
        query = query.filter(Event.end_time >= start)
    if end:
        query = query.filter(Event.start_time <= end)
    events = query.all()
    return {
        "source": "local_sqlite",
        "events": [
            {
                "id": e.id,
                "title": e.title,
                "start_time": e.start_time.isoformat(),
                "end_time": e.end_time.isoformat(),
                "location": e.location,
                "status": e.status,
            }
            for e in events
            if e.status != "cancelled"
        ],
    }


def suggest_free_slots(
    db: Session,
    day: datetime,
    duration_minutes: int = 60,
    work_start_hour: int = 9,
    work_end_hour: int = 18,
) -> dict[str, Any]:
    start_of_day = day.replace(hour=work_start_hour, minute=0, second=0, microsecond=0)
    end_of_day = day.replace(hour=work_end_hour, minute=0, second=0, microsecond=0)

    if mcp_connected(db):
        try:
            result = call_mcp_tool(
                db,
                "suggest_time",
                {
                    "attendeeEmails": [],
                    "startTime": start_of_day.strftime("%Y-%m-%dT%H:%M:%S"),
                    "endTime": end_of_day.strftime("%Y-%m-%dT%H:%M:%S"),
                    "timeZone": timezone_name(),
                    "durationMinutes": duration_minutes,
                },
            )
            return {"source": "google_calendar_mcp", "result": result}
        except Exception as exc:  # noqa: BLE001
            local_error = str(exc)
        else:
            local_error = ""
    else:
        local_error = ""

    busy = (
        db.query(Event)
        .filter(Event.status != "cancelled")
        .filter(Event.start_time < end_of_day)
        .filter(Event.end_time > start_of_day)
        .order_by(Event.start_time.asc())
        .all()
    )
    slots: list[dict[str, str]] = []
    cursor = start_of_day
    duration = timedelta(minutes=duration_minutes)
    for event in busy:
        if event.start_time - cursor >= duration:
            slots.append({"start": cursor.isoformat(), "end": (cursor + duration).isoformat()})
        if event.end_time > cursor:
            cursor = event.end_time
    while cursor + duration <= end_of_day:
        slots.append({"start": cursor.isoformat(), "end": (cursor + duration).isoformat()})
        cursor += duration

    payload: dict[str, Any] = {
        "source": "local_sqlite",
        "day": day.date().isoformat(),
        "busy": [
            {
                "title": e.title,
                "start": e.start_time.isoformat(),
                "end": e.end_time.isoformat(),
            }
            for e in busy
        ],
        "free_slots": slots[:8],
    }
    if local_error:
        payload["mcp_error"] = local_error
    return payload


def search_calendar_events(db: Session, query: str) -> dict[str, Any]:
    needle = (query or "").strip()
    if mcp_connected(db):
        if not needle:
            return list_calendar_events(db)
        try:
            return {
                "source": "google_calendar_mcp",
                "result": call_mcp_tool(db, "search_events", {"query": needle, "pageSize": 20}),
            }
        except Exception as exc:  # noqa: BLE001
            return {"source": "google_calendar_mcp", "error": str(exc)}

    events = db.query(Event).order_by(Event.start_time.asc()).all()
    matches = []
    for event in events:
        blob = f"{event.title} {event.description} {event.location} {event.attendees}".lower()
        if not needle or needle.lower() in blob:
            matches.append(
                {
                    "id": event.id,
                    "title": event.title,
                    "start_time": event.start_time.isoformat(),
                    "end_time": event.end_time.isoformat(),
                    "location": event.location,
                    "status": event.status,
                }
            )
    return {"source": "local_sqlite", "query": needle, "events": matches}


def respond_to_invite(db: Session, event_id: str, response: str) -> dict[str, Any]:
    status_map = {
        "yes": "accepted",
        "accept": "accepted",
        "accepted": "accepted",
        "no": "declined",
        "decline": "declined",
        "declined": "declined",
        "maybe": "tentative",
        "tentative": "tentative",
    }
    response_status = status_map.get((response or "").strip().lower(), response)
    if not mcp_connected(db):
        return {
            "source": "local_sqlite",
            "message": "Connect Google Calendar MCP to respond to real invitations.",
        }
    return {
        "source": "google_calendar_mcp",
        "result": call_mcp_tool(
            db,
            "respond_to_event",
            {
                "eventId": event_id,
                "responseStatus": response_status,
                "calendarId": "primary",
                "notificationLevel": "ALL",
            },
        ),
    }

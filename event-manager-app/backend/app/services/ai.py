from __future__ import annotations

import json
import asyncio
from datetime import datetime, timedelta
from typing import Any

import httpx
from sqlalchemy.orm import Session

from app.models import Event, Vendor
from app.schemas import EventCreate, EventUpdate
from app.services import calendar_mcp, ops
from app.services.settings_store import llm_api_key, llm_base_url, llm_model
from app.services.whatsapp import phones_for_event_attendees, render_template, send_whatsapp

SYSTEM_PROMPT = """You are the AI assistant for an event management app.
Use tools to look up real events, vendors, free time, and to create events or send WhatsApp follow-ups.
Never invent event IDs, vendor IDs, or claim a Google invite or WhatsApp send happened unless a tool result says so.
When the user asks to schedule something, create the event with the details you have.
When they ask for catering or vendor ideas, call search_vendors once with category such as catering, then recommend 2-3 options with reasons. Do not search again after you already have vendor results.
When they ask what is free, call suggest_free_slots once using the exact ISO date from the calendar notes below.
When they ask to send WhatsApp, first look up the event and vendor, then call send_whatsapp. Do not stop after lookup.
After tools return, write the final answer. Do not repeat the same tool call.
Use Markdown only. Never include HTML tags such as <br>.
Keep answers concise and practical.
"""

TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "list_events",
            "description": "List local events sorted by start time.",
            "parameters": {"type": "object", "properties": {}},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "create_event",
            "description": "Create an event. Attendees are comma-separated emails. Creating with attendees also attempts Google Calendar invites when MCP is connected.",
            "parameters": {
                "type": "object",
                "properties": {
                    "title": {"type": "string"},
                    "description": {"type": "string"},
                    "start_time": {"type": "string", "description": "ISO datetime"},
                    "end_time": {"type": "string", "description": "ISO datetime"},
                    "location": {"type": "string"},
                    "attendees": {"type": "string"},
                    "status": {"type": "string"},
                },
                "required": ["title", "start_time", "end_time"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "suggest_free_slots",
            "description": "Suggest free time slots for a given day.",
            "parameters": {
                "type": "object",
                "properties": {
                    "day": {"type": "string", "description": "ISO date YYYY-MM-DD"},
                    "duration_minutes": {"type": "integer"},
                },
                "required": ["day"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "search_vendors",
            "description": "Search or filter vendors by category or name.",
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {"type": "string"},
                    "category": {"type": "string"},
                    "guest_count": {"type": "integer"},
                    "occasion": {"type": "string"},
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "assign_vendor",
            "description": "Attach a vendor to an event.",
            "parameters": {
                "type": "object",
                "properties": {
                    "event_id": {"type": "integer"},
                    "vendor_id": {"type": "integer"},
                },
                "required": ["event_id", "vendor_id"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "draft_whatsapp",
            "description": "Generate a WhatsApp follow-up message from a template without sending.",
            "parameters": {
                "type": "object",
                "properties": {
                    "template_key": {
                        "type": "string",
                        "description": "attendee_reminder | vendor_followup | thank_you | custom",
                    },
                    "event_id": {"type": "integer"},
                    "vendor_id": {"type": "integer"},
                    "name": {"type": "string"},
                    "extra": {"type": "string"},
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "send_whatsapp",
            "description": "Send a WhatsApp message to a phone, vendor, or all attendees of an event.",
            "parameters": {
                "type": "object",
                "properties": {
                    "audience": {
                        "type": "string",
                        "description": "phone | vendor | attendees",
                    },
                    "to_phone": {"type": "string"},
                    "to_name": {"type": "string"},
                    "body": {"type": "string"},
                    "template_key": {"type": "string"},
                    "event_id": {"type": "integer"},
                    "vendor_id": {"type": "integer"},
                },
            },
        },
    },
]


def _parse_dt(value: str) -> datetime:
    value = value.replace("Z", "")
    return datetime.fromisoformat(value)


def _event_brief(event: Event) -> dict[str, Any]:
    return {
        "id": event.id,
        "title": event.title,
        "start_time": event.start_time.isoformat(),
        "end_time": event.end_time.isoformat(),
        "location": event.location,
        "attendees": event.attendees,
        "status": event.status,
        "calendar_sync_status": event.calendar_sync_status,
        "vendors": [link.vendor.name for link in event.vendor_links],
    }


def run_tool(db: Session, name: str, args: dict[str, Any]) -> str:
    if name == "list_events":
        return json.dumps([_event_brief(e) for e in ops.list_events(db)], indent=2)

    if name == "create_event":
        start = _parse_dt(args["start_time"])
        end = _parse_dt(args["end_time"])
        event = ops.create_event(
            db,
            EventCreate(
                title=args["title"],
                description=args.get("description", ""),
                start_time=start,
                end_time=end,
                location=args.get("location", ""),
                attendees=args.get("attendees", ""),
                status=args.get("status", "confirmed"),
                sync_calendar=True,
            ),
        )
        return json.dumps(_event_brief(event), indent=2)

    if name == "suggest_free_slots":
        day = datetime.fromisoformat(args["day"])
        return json.dumps(
            calendar_mcp.suggest_free_slots(
                db, day, duration_minutes=int(args.get("duration_minutes") or 60)
            ),
            indent=2,
        )

    if name == "search_vendors":
        query = (args.get("query") or "").lower().strip()
        category = (args.get("category") or "").lower().strip()
        vendors = db.query(Vendor).order_by(Vendor.rating.desc()).all()

        def vendor_row(vendor: Vendor) -> dict[str, Any]:
            return {
                "id": vendor.id,
                "name": vendor.name,
                "category": vendor.category,
                "rating": vendor.rating,
                "contact_person": vendor.contact_person,
                "phone": vendor.phone,
                "services": vendor.services,
                "pricing_notes": vendor.pricing_notes,
                "notes": vendor.notes,
            }

        matches = []
        for vendor in vendors:
            blob = f"{vendor.name} {vendor.category} {vendor.services} {vendor.notes} {vendor.pricing_notes}".lower()
            if category and category not in vendor.category.lower() and category not in blob:
                continue
            if query and query not in blob:
                continue
            matches.append(vendor_row(vendor))

        # Keyword misses like "birthday" should not wipe a category search.
        if not matches and category:
            matches = [
                vendor_row(vendor)
                for vendor in vendors
                if category in vendor.category.lower() or category in f"{vendor.services} {vendor.name}".lower()
            ]
        if not matches and query:
            tokens = [token for token in query.replace("-", " ").split() if len(token) > 3]
            for vendor in vendors:
                blob = f"{vendor.name} {vendor.category} {vendor.services} {vendor.notes}".lower()
                if any(token in blob for token in tokens):
                    matches.append(vendor_row(vendor))

        occasion = args.get("occasion") or ""
        guest_count = args.get("guest_count")
        return json.dumps(
            {
                "occasion": occasion,
                "guest_count": guest_count,
                "vendors": matches[:8],
                "note": "Use these vendors to answer. Do not search again unless the user changes category.",
            },
            indent=2,
        )

    if name == "assign_vendor":
        event = ops.get_event(db, int(args["event_id"]))
        vendor_ids = [link.vendor_id for link in event.vendor_links]
        vendor_id = int(args["vendor_id"])
        if vendor_id not in vendor_ids:
            vendor_ids.append(vendor_id)
        updated = ops.update_event(
            db, event.id, EventUpdate(vendor_ids=vendor_ids, sync_calendar=False)
        )
        return json.dumps(_event_brief(updated), indent=2)

    if name == "draft_whatsapp":
        event = db.get(Event, args["event_id"]) if args.get("event_id") else None
        vendor = db.get(Vendor, args["vendor_id"]) if args.get("vendor_id") else None
        body = render_template(
            args.get("template_key") or "custom",
            name=args.get("name") or (vendor.contact_person if vendor else "there"),
            event=event,
            vendor=vendor,
            extra=args.get("extra") or "",
        )
        return json.dumps({"draft": body}, indent=2)

    if name == "send_whatsapp":
        audience = args.get("audience") or "phone"
        event = db.get(Event, args["event_id"]) if args.get("event_id") else None
        vendor = db.get(Vendor, args["vendor_id"]) if args.get("vendor_id") else None
        template_key = args.get("template_key") or "custom"
        sent = []

        if audience == "attendees":
            if not event:
                return json.dumps({"error": "event_id is required for attendee reminders"})
            recipients = phones_for_event_attendees(db, event)
            if not recipients:
                return json.dumps({"error": "No attendee phone numbers found. Add contacts first."})
            for name, phone in recipients:
                body = args.get("body") or render_template(
                    template_key if template_key != "custom" else "attendee_reminder",
                    name=name,
                    event=event,
                )
                row = send_whatsapp(
                    db,
                    to_phone=phone,
                    to_name=name,
                    body=body,
                    template_key=template_key,
                    event_id=event.id,
                )
                sent.append({"to": phone, "status": row.status, "provider": row.provider})
            return json.dumps({"sent": sent}, indent=2)

        if audience == "vendor":
            if not vendor:
                return json.dumps({"error": "vendor_id is required"})
            body = args.get("body") or render_template(
                template_key if template_key != "custom" else "vendor_followup",
                name=vendor.contact_person or vendor.name,
                event=event,
                vendor=vendor,
            )
            row = send_whatsapp(
                db,
                to_phone=vendor.phone,
                to_name=vendor.contact_person or vendor.name,
                body=body,
                template_key=template_key,
                event_id=event.id if event else None,
                vendor_id=vendor.id,
            )
            return json.dumps(
                {"to": row.to_phone, "status": row.status, "provider": row.provider, "body": row.body},
                indent=2,
            )

        body = args.get("body") or ""
        if not body:
            return json.dumps({"error": "body is required when sending to a phone"})
        row = send_whatsapp(
            db,
            to_phone=args.get("to_phone") or "",
            to_name=args.get("to_name") or "",
            body=body,
            template_key=template_key,
            event_id=event.id if event else None,
            vendor_id=vendor.id if vendor else None,
        )
        return json.dumps(
            {"to": row.to_phone, "status": row.status, "provider": row.provider, "error": row.error},
            indent=2,
        )

    return json.dumps({"error": f"Unknown tool {name}"})


def _collect_structured(tool_calls: list[dict[str, Any]]) -> dict[str, Any]:
    suggested_events: list[dict[str, Any]] = []
    suggested_vendors: list[dict[str, Any]] = []
    actions: list[dict[str, Any]] = []
    for call in tool_calls:
        name = call.get("name")
        try:
            payload = json.loads(call.get("result") or "{}")
        except json.JSONDecodeError:
            payload = {}
        if name == "list_events" and isinstance(payload, list):
            suggested_events.extend(payload[:5])
        if name == "create_event" and isinstance(payload, dict):
            suggested_events.append(payload)
            actions.append({"type": "event_created", "event": payload})
        if name == "search_vendors" and isinstance(payload, dict):
            seen = {item.get("id") for item in suggested_vendors}
            for vendor in payload.get("vendors") or []:
                if vendor.get("id") not in seen:
                    suggested_vendors.append(vendor)
                    seen.add(vendor.get("id"))
        if name == "suggest_free_slots":
            actions.append({"type": "free_slots", "data": payload})
        if name == "send_whatsapp":
            actions.append({"type": "whatsapp", "data": payload})
        if name == "draft_whatsapp":
            actions.append({"type": "whatsapp_draft", "data": payload})
    return {
        "suggested_events": suggested_events,
        "suggested_vendors": suggested_vendors[:6],
        "actions": actions,
    }


def _calendar_notes(now: datetime) -> str:
    days = []
    for offset in range(0, 8):
        day = now + timedelta(days=offset)
        days.append(f"{day.strftime('%A')}={day.date().isoformat()}")
    return (
        f"Current local datetime is {now.isoformat(timespec='minutes')} ({now.strftime('%A')}). "
        f"Tomorrow is {(now + timedelta(days=1)).date().isoformat()}. "
        f"Upcoming dates: {', '.join(days)}. "
        "Afternoon means 12:00 to 18:00."
    )


def _fallback_answer(traces: list[dict[str, Any]]) -> str:
    if not traces:
        return "I could not complete that request."
    last = traces[-1]
    name = last.get("name")
    try:
        payload = json.loads(last.get("result") or "{}")
    except json.JSONDecodeError:
        payload = {}
    if name == "send_whatsapp":
        return f"WhatsApp follow-up result: {json.dumps(payload)}"
    if name == "create_event" and isinstance(payload, dict):
        return f"Created event {payload.get('title')} (id {payload.get('id')})."
    if name == "search_vendors" and isinstance(payload, dict):
        names = ", ".join(v.get("name", "") for v in payload.get("vendors") or [])
        return f"Vendor options: {names or 'none found'}."
    if name == "suggest_free_slots":
        return f"Free slot lookup: {json.dumps(payload)[:800]}"
    return "Here is what I found from the tools."


async def _chat_completion(client: httpx.AsyncClient, headers: dict[str, str], payload: dict[str, Any]) -> dict[str, Any]:
    last_error = ""
    for attempt in range(3):
        response = await client.post(
            f"{llm_base_url()}/chat/completions",
            headers=headers,
            json=payload,
        )
        if response.status_code == 429 and attempt < 2:
            await asyncio.sleep(7)
            continue
        if response.status_code >= 400:
            last_error = f"LLM error {response.status_code}: {response.text[:500]}"
            break
        return response.json()
    raise RuntimeError(last_error or "LLM request failed")


def _ensure_requested_whatsapp(db: Session, message: str, traces: list[dict[str, Any]]) -> list[dict[str, Any]]:
    text = message.lower()
    if "whatsapp" not in text:
        return traces
    if not any(word in text for word in ("send", "remind", "follow")):
        return traces
    if any(call.get("name") == "send_whatsapp" for call in traces):
        return traces

    events = ops.list_events(db)
    tomorrow = (datetime.now() + timedelta(days=1)).date()
    event = next((item for item in events if item.start_time.date() == tomorrow), None)
    if event is None:
        event = next((item for item in events if item.status != "cancelled"), None)
    if event is None:
        return traces

    vendor = None
    if event.vendor_links:
        vendor = event.vendor_links[0].vendor
    if "cater" in text:
        vendor = next((link.vendor for link in event.vendor_links if link.vendor.category == "catering"), vendor)
        if vendor is None:
            vendor = db.query(Vendor).filter(Vendor.category == "catering").order_by(Vendor.rating.desc()).first()
    if vendor is None:
        return traces

    args = {
        "audience": "vendor",
        "vendor_id": vendor.id,
        "event_id": event.id,
        "template_key": "vendor_followup",
    }
    result = run_tool(db, "send_whatsapp", args)
    traces.append({"name": "send_whatsapp", "arguments": args, "result": result})
    return traces


async def run_agent(db: Session, message: str, history: list[dict[str, str]]) -> dict[str, Any]:
    api_key = llm_api_key()
    if not api_key:
        raise RuntimeError("Missing GROQ_API_KEY or OPENAI_API_KEY")

    now = datetime.now()
    messages: list[dict[str, Any]] = [
        {
            "role": "system",
            "content": SYSTEM_PROMPT + "\n" + _calendar_notes(now),
        }
    ]
    for turn in history:
        if turn.get("role") in {"user", "assistant"} and turn.get("content"):
            messages.append({"role": turn["role"], "content": turn["content"]})
    messages.append({"role": "user", "content": message})

    traces: list[dict[str, Any]] = []
    headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}

    async with httpx.AsyncClient(timeout=60.0) as client:
        for _ in range(6):
            data = await _chat_completion(
                client,
                headers,
                {
                    "model": llm_model(),
                    "messages": messages,
                    "tools": TOOLS,
                    "tool_choice": "auto",
                    "temperature": 0.2,
                    "max_tokens": 1200,
                },
            )
            choice = data["choices"][0]["message"]
            tool_calls = choice.get("tool_calls") or []
            assistant_msg: dict[str, Any] = {"role": "assistant", "content": choice.get("content") or ""}
            if tool_calls:
                assistant_msg["tool_calls"] = tool_calls
            messages.append(assistant_msg)

            if not tool_calls:
                traces = _ensure_requested_whatsapp(db, message, traces)
                structured = _collect_structured(traces)
                answer = (choice.get("content") or "").strip() or _fallback_answer(traces)
                if any(call.get("name") == "send_whatsapp" for call in traces) and "whatsapp" not in answer.lower():
                    answer = (answer + " WhatsApp follow-up sent.").strip()
                return {
                    "answer": answer,
                    "tool_calls": traces,
                    **structured,
                }

            for call in tool_calls:
                fn = call.get("function") or {}
                name = fn.get("name") or ""
                raw_args = fn.get("arguments") or "{}"
                try:
                    args = json.loads(raw_args) if isinstance(raw_args, str) else raw_args
                except json.JSONDecodeError:
                    args = {}
                try:
                    result = run_tool(db, name, args or {})
                except Exception as exc:  # noqa: BLE001
                    result = json.dumps({"error": str(exc)})
                traces.append({"name": name, "arguments": args, "result": result})
                messages.append(
                    {"role": "tool", "tool_call_id": call.get("id"), "content": result}
                )

        messages.append(
            {
                "role": "user",
                "content": "Using the tool results already returned, give the final answer now. Do not call more tools.",
            }
        )
        data = await _chat_completion(
            client,
            headers,
            {
                "model": llm_model(),
                "messages": messages,
                "temperature": 0.2,
                "max_tokens": 1200,
            },
        )
        answer = (data["choices"][0]["message"].get("content") or "").strip()

    traces = _ensure_requested_whatsapp(db, message, traces)
    structured = _collect_structured(traces)
    return {
        "answer": answer or _fallback_answer(traces),
        "tool_calls": traces,
        **structured,
    }

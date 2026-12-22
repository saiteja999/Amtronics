"""
Simulated MCP tool layer for the Frontdesk demo.

Each function below is what a real MCP server tool would look like, e.g.:
  - Google Workspace MCP → calendar_list_today / inbox_list_unread
  - HubSpot MCP          → crm_list_stale_leads
  - QuickBooks MCP       → invoices_list_overdue / invoices_draft_reminder
  - Gusto MCP            → payroll_status / hr_create_onboarding_checklist

Later: replace bodies with MCP client calls; keep names + args the same.
"""

from __future__ import annotations

import json
from datetime import date, datetime, timedelta
from functools import lru_cache
from pathlib import Path
from typing import Any, Callable

DATA_PATH = Path(__file__).resolve().parent.parent / "data" / "office_state.json"


@lru_cache(maxsize=1)
def _raw_state() -> dict[str, Any]:
    return json.loads(DATA_PATH.read_text(encoding="utf-8"))


def _today() -> date:
    return date.today()


def _resolve_date(offset_days: int) -> str:
    return (_today() + timedelta(days=offset_days)).isoformat()


def load_office_state() -> dict[str, Any]:
    """Return office data with dates resolved relative to today (demo-friendly)."""
    raw = _raw_state()
    state = json.loads(json.dumps(raw))  # deep copy

    for event in state["calendar"]:
        event["date"] = _resolve_date(event.pop("date_offset_days"))

    for inv in state["invoices"]:
        inv["due_date"] = _resolve_date(inv.pop("due_date_offset_days"))
        due = date.fromisoformat(inv["due_date"])
        if inv["status"] == "overdue" or due < _today():
            inv["status"] = "overdue" if due < _today() else inv["status"]
            inv["days_overdue"] = max((_today() - due).days, 0)
        else:
            inv["days_until_due"] = (due - _today()).days

    for lead in state["leads"]:
        lead["last_touch_date"] = (_today() - timedelta(days=lead["last_touch_days_ago"])).isoformat()

    for mail in state["inbox"]:
        received = datetime.now() - timedelta(hours=mail["received_hours_ago"])
        mail["received_at"] = received.isoformat(timespec="minutes")

    return state


def _ok(payload: Any) -> str:
    return json.dumps(payload, indent=2)


# ---- Calendar (→ Google Workspace MCP) ----

def calendar_list_today() -> str:
    """List today's calendar meetings, including which ones need prep."""
    state = load_office_state()
    today = _today().isoformat()
    events = [e for e in state["calendar"] if e["date"] == today]
    return _ok(
        {
            "source": "mcp://calendar (simulated)",
            "date": today,
            "count": len(events),
            "events": events,
            "needs_prep": [e for e in events if e.get("needs_prep")],
        }
    )


def calendar_list_upcoming(days: int = 3) -> str:
    """List meetings in the next N days (including today)."""
    state = load_office_state()
    days = max(1, min(int(days), 14))
    start = _today()
    end = start + timedelta(days=days - 1)
    events = []
    for e in state["calendar"]:
        d = date.fromisoformat(e["date"])
        if start <= d <= end:
            events.append(e)
    return _ok(
        {
            "source": "mcp://calendar (simulated)",
            "from": start.isoformat(),
            "to": end.isoformat(),
            "events": events,
        }
    )


# ---- CRM (→ HubSpot / Salesforce MCP) ----

def crm_list_stale_leads(min_days_since_touch: int = 5, stages: str = "warm,hot") -> str:
    """List leads that have not been followed up within min_days_since_touch."""
    state = load_office_state()
    allowed = {s.strip().lower() for s in stages.split(",") if s.strip()}
    min_days = max(1, int(min_days_since_touch))
    matches = [
        lead
        for lead in state["leads"]
        if lead["stage"].lower() in allowed and lead["last_touch_days_ago"] >= min_days
    ]
    matches.sort(key=lambda x: x["last_touch_days_ago"], reverse=True)
    return _ok(
        {
            "source": "mcp://crm (simulated → HubSpot/Salesforce)",
            "filter": {"min_days_since_touch": min_days, "stages": sorted(allowed)},
            "count": len(matches),
            "leads": matches,
        }
    )


def crm_list_leads(stage: str = "all") -> str:
    """List CRM leads, optionally filtered by stage (warm|hot|cold|all)."""
    state = load_office_state()
    stage = stage.lower().strip()
    leads = state["leads"]
    if stage != "all":
        leads = [l for l in leads if l["stage"].lower() == stage]
    return _ok({"source": "mcp://crm (simulated)", "stage": stage, "leads": leads})


# ---- Invoices (→ QuickBooks MCP) ----

def invoices_list_overdue() -> str:
    """List overdue invoices that need collection follow-up."""
    state = load_office_state()
    overdue = [i for i in state["invoices"] if i.get("status") == "overdue"]
    overdue.sort(key=lambda x: x.get("days_overdue", 0), reverse=True)
    total = sum(i["amount_usd"] for i in overdue)
    return _ok(
        {
            "source": "mcp://invoices (simulated → QuickBooks)",
            "count": len(overdue),
            "total_overdue_usd": total,
            "invoices": overdue,
        }
    )


def invoices_draft_reminder(invoice_id: str = "") -> str:
    """Draft a polite reminder email for an overdue invoice (or the oldest overdue if id blank)."""
    state = load_office_state()
    overdue = [i for i in state["invoices"] if i.get("status") == "overdue"]
    if not overdue:
        return _ok({"error": "No overdue invoices found."})

    target = None
    if invoice_id:
        target = next((i for i in overdue if i["id"] == invoice_id), None)
        if not target:
            return _ok({"error": f"Invoice {invoice_id} not found or not overdue."})
    else:
        target = sorted(overdue, key=lambda x: x.get("days_overdue", 0), reverse=True)[0]

    draft = (
        f"Hi {target['client']} team,\n\n"
        f"Friendly reminder that invoice {target['id']} for "
        f"${target['amount_usd']:,.2f} was due on {target['due_date']} "
        f"({target.get('days_overdue', 0)} days ago).\n\n"
        "Please let us know if you need a copy of the invoice or want to arrange payment. "
        "Happy to help either way.\n\n"
        "Thanks,\nNorthline Studio Billing"
    )
    return _ok(
        {
            "source": "mcp://invoices (simulated → QuickBooks)",
            "action": "draft_reminder",
            "invoice": target,
            "to": target["contact_email"],
            "subject": f"Friendly reminder - invoice {target['id']}",
            "body": draft,
            "note": "Draft only - not sent. Real QuickBooks/Gmail MCP can send after approval.",
        }
    )


# ---- Payroll / HR (→ Gusto MCP) ----

def payroll_status() -> str:
    """Return current payroll blockers (missing timesheets, bank details, etc.)."""
    state = load_office_state()
    people = state["payroll"]
    blockers = [p for p in people if p["status"] != "ready"]
    return _ok(
        {
            "source": "mcp://payroll (simulated → Gusto)",
            "pay_period": "current",
            "ready_count": sum(1 for p in people if p["status"] == "ready"),
            "blocker_count": len(blockers),
            "blockers": blockers,
            "all": people,
        }
    )


def hr_create_onboarding_checklist(employee_name: str, start_day: str = "Monday") -> str:
    """Create an onboarding checklist for a new hire starting on start_day."""
    state = load_office_state()
    name = (employee_name or "New Hire").strip()
    items = [
        {"step": i + 1, "task": task, "owner": "HR/Ops", "done": False}
        for i, task in enumerate(state["onboarding_template"])
    ]
    return _ok(
        {
            "source": "mcp://hr (simulated → Gusto/Notion)",
            "employee": name,
            "starts": start_day,
            "checklist": items,
            "suggested_kickoff": f"Schedule manager kickoff for {name} on {start_day} morning.",
        }
    )


# ---- Inbox (→ Gmail / Workspace MCP) ----

def inbox_list_unread() -> str:
    """List unread inbox messages that may need action."""
    state = load_office_state()
    unread = [m for m in state["inbox"] if m.get("unread")]
    return _ok(
        {
            "source": "mcp://inbox (simulated → Google Workspace)",
            "count": len(unread),
            "messages": unread,
        }
    )


# ---- Morning briefing aggregator ----

def office_morning_status() -> str:
    """One-shot morning view across sales, finance, HR, calendar, and inbox."""
    # Composes other tools - in production this could be parallel MCP calls.
    return _ok(
        {
            "source": "mcp://office-briefing (simulated aggregator)",
            "generated_for": _today().isoformat(),
            "calendar_today": json.loads(calendar_list_today()),
            "stale_warm_leads": json.loads(crm_list_stale_leads(5, "warm,hot")),
            "overdue_invoices": json.loads(invoices_list_overdue()),
            "payroll": json.loads(payroll_status()),
            "unread_inbox": json.loads(inbox_list_unread()),
        }
    )


# Registry used by the agent (OpenAI/Groq tool-calling format)
TOOLS: list[dict[str, Any]] = [
    {
        "type": "function",
        "function": {
            "name": "calendar_list_today",
            "description": "List today's meetings and which ones need prep.",
            "parameters": {"type": "object", "properties": {}, "additionalProperties": False},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "calendar_list_upcoming",
            "description": "List upcoming meetings for the next N days.",
            "parameters": {
                "type": "object",
                "properties": {
                    "days": {
                        "type": "integer",
                        "description": "Number of days ahead including today (1-14).",
                        "default": 3,
                    }
                },
                "additionalProperties": False,
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "crm_list_stale_leads",
            "description": "List warm/hot leads that have not been followed up recently.",
            "parameters": {
                "type": "object",
                "properties": {
                    "min_days_since_touch": {
                        "type": "integer",
                        "description": "Minimum days since last touch.",
                        "default": 5,
                    },
                    "stages": {
                        "type": "string",
                        "description": "Comma-separated stages, e.g. 'warm,hot'.",
                        "default": "warm,hot",
                    },
                },
                "additionalProperties": False,
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "crm_list_leads",
            "description": "List CRM leads, optionally by stage.",
            "parameters": {
                "type": "object",
                "properties": {
                    "stage": {
                        "type": "string",
                        "description": "warm | hot | cold | all",
                        "default": "all",
                    }
                },
                "additionalProperties": False,
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "invoices_list_overdue",
            "description": "List overdue invoices and total AR overdue.",
            "parameters": {"type": "object", "properties": {}, "additionalProperties": False},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "invoices_draft_reminder",
            "description": "Draft a polite reminder for an overdue invoice.",
            "parameters": {
                "type": "object",
                "properties": {
                    "invoice_id": {
                        "type": "string",
                        "description": "Invoice id like inv_501. Leave empty for the most overdue.",
                        "default": "",
                    }
                },
                "additionalProperties": False,
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "payroll_status",
            "description": "Show payroll readiness and blockers for the current period.",
            "parameters": {"type": "object", "properties": {}, "additionalProperties": False},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "hr_create_onboarding_checklist",
            "description": "Create an onboarding checklist for a new hire.",
            "parameters": {
                "type": "object",
                "properties": {
                    "employee_name": {
                        "type": "string",
                        "description": "New hire full name.",
                    },
                    "start_day": {
                        "type": "string",
                        "description": "Start day label, e.g. Monday.",
                        "default": "Monday",
                    },
                },
                "required": ["employee_name"],
                "additionalProperties": False,
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "inbox_list_unread",
            "description": "List unread email that may need action.",
            "parameters": {"type": "object", "properties": {}, "additionalProperties": False},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "office_morning_status",
            "description": (
                "One morning briefing across calendar, stale leads, overdue invoices, "
                "payroll blockers, and unread inbox."
            ),
            "parameters": {"type": "object", "properties": {}, "additionalProperties": False},
        },
    },
]

TOOL_MAP: dict[str, Callable[..., str]] = {
    "calendar_list_today": calendar_list_today,
    "calendar_list_upcoming": calendar_list_upcoming,
    "crm_list_stale_leads": crm_list_stale_leads,
    "crm_list_leads": crm_list_leads,
    "invoices_list_overdue": invoices_list_overdue,
    "invoices_draft_reminder": invoices_draft_reminder,
    "payroll_status": payroll_status,
    "hr_create_onboarding_checklist": hr_create_onboarding_checklist,
    "inbox_list_unread": inbox_list_unread,
    "office_morning_status": office_morning_status,
}


def get_tool_schemas() -> list[dict[str, Any]]:
    return TOOLS


def run_tool(name: str, arguments: dict[str, Any] | None = None) -> str:
    fn = TOOL_MAP.get(name)
    if not fn:
        return _ok({"error": f"Unknown tool: {name}"})
    arguments = arguments or {}
    try:
        return fn(**arguments)
    except TypeError as exc:
        return _ok({"error": f"Bad arguments for {name}: {exc}"})
    except Exception as exc:  # noqa: BLE001 - surface tool errors to the agent
        return _ok({"error": f"{name} failed: {exc}"})

"""
Frontdesk agent: Groq + tool calling over simulated MCP tools.

In production, the same loop talks to real MCP servers (HubSpot, Google Workspace,
QuickBooks, Gusto, Slack, etc.) instead of tools.mcp_sim.
"""

from __future__ import annotations

import json
import os
from typing import Any

from groq import Groq

from tools.mcp_sim import TOOLS, run_tool

# Free/developer-tier friendly model with tool calling
GROQ_MODEL = "openai/gpt-oss-20b"
MAX_TOOL_ROUNDS = 6

SYSTEM_PROMPT = """You are Frontdesk, an AI office OS assistant for a small company.
You help with calendar, CRM/leads, invoices, payroll/HR, and inbox triage.

Rules:
- Use the available tools to fetch live office data before answering factual questions.
- Prefer tools over guessing. You may call multiple tools when needed.
- Be concise, practical, and action-oriented (what needs attention + next steps).
- When drafting emails or checklists, return the draft clearly for human approval.
- Never claim you sent an email or changed payroll unless a tool result says so.
- If a tool returns an error, explain it briefly and suggest what to try next.
- Frame answers as an office briefing when the user asks for morning status / overview.
"""


def _client() -> Groq:
    api_key = os.getenv("GROQ_API_KEY", "").strip()
    if not api_key:
        raise ValueError("Missing GROQ_API_KEY. Copy .env.example to .env and add your Groq key.")
    return Groq(api_key=api_key)


def _parse_args(raw: str | dict[str, Any] | None) -> dict[str, Any]:
    if raw is None:
        return {}
    if isinstance(raw, dict):
        return raw
    raw = raw.strip()
    if not raw:
        return {}
    try:
        data = json.loads(raw)
        return data if isinstance(data, dict) else {}
    except json.JSONDecodeError:
        return {}


def run_agent(user_message: str, history: list[dict[str, str]] | None = None) -> dict[str, Any]:
    """
    Run one agent turn.

    Returns:
      {
        "answer": str,
        "tool_calls": [{"name", "arguments", "result"}, ...]
      }
    """
    client = _client()
    messages: list[dict[str, Any]] = [{"role": "system", "content": SYSTEM_PROMPT}]

    for turn in history or []:
        role = turn.get("role")
        content = turn.get("content", "")
        if role in {"user", "assistant"} and content:
            messages.append({"role": role, "content": content})

    messages.append({"role": "user", "content": user_message})

    traces: list[dict[str, Any]] = []

    for _ in range(MAX_TOOL_ROUNDS):
        completion = client.chat.completions.create(
            model=GROQ_MODEL,
            messages=messages,
            tools=TOOLS,
            tool_choice="auto",
            temperature=0.2,
            max_tokens=1200,
        )
        choice = completion.choices[0].message
        tool_calls = choice.tool_calls or []

        # Append assistant message (with tool calls if any)
        assistant_msg: dict[str, Any] = {
            "role": "assistant",
            "content": choice.content or "",
        }
        if tool_calls:
            assistant_msg["tool_calls"] = [
                {
                    "id": tc.id,
                    "type": "function",
                    "function": {
                        "name": tc.function.name,
                        "arguments": tc.function.arguments or "{}",
                    },
                }
                for tc in tool_calls
            ]
        messages.append(assistant_msg)

        if not tool_calls:
            answer = (choice.content or "").strip() or "Done."
            return {"answer": answer, "tool_calls": traces}

        for tc in tool_calls:
            name = tc.function.name
            args = _parse_args(tc.function.arguments)
            result = run_tool(name, args)
            traces.append({"name": name, "arguments": args, "result": result})
            messages.append(
                {
                    "role": "tool",
                    "tool_call_id": tc.id,
                    "content": result,
                }
            )

    return {
        "answer": (
            "I hit the tool-call limit while gathering office data. "
            "Try a more specific question, or ask again for a shorter briefing."
        ),
        "tool_calls": traces,
    }

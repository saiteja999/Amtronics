"""Frontdesk - AI office OS demo (simulated MCP tools + Groq)."""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path

import streamlit as st
from dotenv import load_dotenv

# Allow `streamlit run app.py` from this folder
ROOT = Path(__file__).resolve().parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

load_dotenv(ROOT / ".env")
# Reuse Groq key from the sibling RAG prototype if present
if not os.getenv("GROQ_API_KEY"):
    load_dotenv(ROOT.parent / "rag-chatbot-prototype" / ".env")

from agent import run_agent  # noqa: E402

st.set_page_config(
    page_title="Frontdesk - AI Office OS",
    page_icon="🗂️",
    layout="centered",
)

SAMPLE_PROMPTS = [
    "What’s on my calendar today and which meetings need prep?",
    "List warm leads that haven’t been followed up in 5 days",
    "Draft a polite invoice reminder for overdue clients",
    "Give me a one-morning office status across sales, finance, and HR",
    "Create an onboarding checklist for Taylor Brooks starting Monday",
]


def env_ready() -> tuple[bool, list[str]]:
    missing = []
    if not os.getenv("GROQ_API_KEY", "").strip():
        missing.append("GROQ_API_KEY")
    return (len(missing) == 0, missing)


if "messages" not in st.session_state:
    st.session_state.messages = []


with st.sidebar:
    st.title("Frontdesk")
    st.caption("AI office OS demo - one agent across calendar, CRM, invoices, payroll & inbox.")

    ready, missing = env_ready()
    if ready:
        st.success("Groq key loaded")
    else:
        st.error("Missing: " + ", ".join(missing))
        st.info("Add GROQ_API_KEY to `.env` (or reuse rag-chatbot-prototype/.env).")

    st.markdown("**Try asking**")
    for prompt in SAMPLE_PROMPTS:
        if st.button(prompt, key=f"sample_{hash(prompt)}", use_container_width=True, disabled=not ready):
            st.session_state["_pending_prompt"] = prompt
            st.rerun()

    if st.button("Clear chat", use_container_width=True):
        st.session_state.messages = []
        st.rerun()

    st.markdown("---")
    with st.expander("Know more - this is just a demo", expanded=False):
        st.markdown(
            """
This prototype shows how an **AI Office OS** can manage the whole back office
through tool calls that mirror **MCP (Model Context Protocol)** servers.

**Simulated today → real MCP next**
- Calendar / Email → Google Workspace MCP
- CRM / leads → HubSpot or Salesforce MCP
- Invoices → QuickBooks Online MCP
- Payroll / HR → Gusto MCP
- Team chat → Slack MCP
- Or connect many apps via Zapier / n8n MCP

**Paid upgrades clients ask for**
- Live OAuth to their real tools
- Approval gates before sending email or changing payroll
- Multi-tenant hosting + custom branding
- Morning digest Slack/email automation
- Audit log of every tool call

**Contact for a custom build:** [your-email@example.com](mailto:your-email@example.com)
            """.strip()
        )


st.header("Run the whole office, not just the CRM tab")
st.write(
    "Ask in plain language. The agent decides which office tools to call "
    "(simulated MCP), shows what it used, and returns a clean answer."
)

for message in st.session_state.messages:
    with st.chat_message(message["role"]):
        st.markdown(message["content"])
        if message.get("tool_calls"):
            with st.expander("Tools called (MCP-style)"):
                for i, tc in enumerate(message["tool_calls"], start=1):
                    st.markdown(f"**{i}. `{tc['name']}`**")
                    if tc.get("arguments"):
                        st.code(json.dumps(tc["arguments"], indent=2), language="json")
                    st.code(tc.get("result", ""), language="json")

pending = st.session_state.pop("_pending_prompt", None)
prompt = st.chat_input("Ask Frontdesk about calendar, leads, invoices, payroll…", disabled=not ready)
if pending:
    prompt = pending

if prompt:
    st.session_state.messages.append({"role": "user", "content": prompt})
    with st.chat_message("user"):
        st.markdown(prompt)

    history = [
        {"role": m["role"], "content": m["content"]}
        for m in st.session_state.messages[:-1]
        if m["role"] in {"user", "assistant"}
    ]

    with st.chat_message("assistant"):
        with st.spinner("Calling office tools…"):
            try:
                result = run_agent(prompt, history=history)
                answer = result["answer"]
                tool_calls = result.get("tool_calls") or []
                st.markdown(answer)
                if tool_calls:
                    with st.expander("Tools called (MCP-style)", expanded=True):
                        for i, tc in enumerate(tool_calls, start=1):
                            st.markdown(f"**{i}. `{tc['name']}`**")
                            if tc.get("arguments"):
                                st.code(json.dumps(tc["arguments"], indent=2), language="json")
                            st.code(tc.get("result", ""), language="json")
            except Exception as exc:  # noqa: BLE001
                answer = f"Sorry - something went wrong: `{exc}`"
                tool_calls = []
                st.error(answer)

    st.session_state.messages.append(
        {"role": "assistant", "content": answer, "tool_calls": tool_calls}
    )

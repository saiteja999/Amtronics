"""Simulated office tools.

These mirror how real MCP servers expose actions (calendar, CRM, invoices, etc.).
Swap the implementations in mcp_sim.py for live MCP clients later - keep the
tool names/signatures stable so the agent layer barely changes.
"""

from tools.mcp_sim import TOOLS, TOOL_MAP, get_tool_schemas

__all__ = ["TOOLS", "TOOL_MAP", "get_tool_schemas"]

import { useEffect, useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { api } from "../api";
import type { AppStatus } from "../types";

const links = [
  { to: "/", label: "Events" },
  { to: "/vendors", label: "Vendors" },
  { to: "/chat", label: "AI chat" },
  { to: "/whatsapp", label: "WhatsApp" },
  { to: "/settings", label: "Settings" },
];

export default function Layout() {
  const [status, setStatus] = useState<AppStatus | null>(null);

  useEffect(() => {
    api.status().then(setStatus).catch(() => setStatus(null));
  }, []);

  return (
    <div className="shell">
      <aside className="nav">
        <p className="eyebrow">Event operations</p>
        <h1 className="brand">Lumen</h1>
        <p className="tagline">Plan events, brief vendors, and follow up on WhatsApp from one desk.</p>
        <nav>
          {links.map((link) => (
            <NavLink key={link.to} to={link.to} end={link.to === "/"} className="nav-link">
              {link.label}
            </NavLink>
          ))}
        </nav>
        <div className="status-stack">
          <span className={`pill ${status?.llm_configured ? "ok" : ""}`}>
            {status?.llm_configured ? "LLM ready" : "LLM key missing"}
          </span>
          <span className={`pill ${status?.calendar_mcp_connected ? "ok" : ""}`}>
            {status?.calendar_mcp_connected ? "Calendar MCP connected" : "Calendar MCP local mode"}
          </span>
          <span className={`pill ${status?.whatsapp_provider === "twilio" ? "ok" : ""}`}>
            WhatsApp: {status?.whatsapp_provider || "..."}
          </span>
        </div>
      </aside>
      <main className="main">
        <Outlet />
      </main>
    </div>
  );
}

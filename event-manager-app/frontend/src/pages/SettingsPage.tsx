import { useEffect, useState, type FormEvent } from "react";
import { api } from "../api";
import type { AppStatus } from "../types";

export default function SettingsPage() {
  const [status, setStatus] = useState<AppStatus | null>(null);
  const [token, setToken] = useState("");
  const [query, setQuery] = useState("");
  const [inviteId, setInviteId] = useState("");
  const [calendarResult, setCalendarResult] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api.status().then(setStatus).catch((err: Error) => setError(err.message));
  }, []);

  async function saveToken(e: FormEvent) {
    e.preventDefault();
    setError("");
    try {
      const result = await api.saveCalendarToken(token);
      setNotice(
        result.calendar_mcp_connected
          ? "Calendar MCP token saved. New events with attendees will attempt real invites."
          : "Token cleared. Calendar stays in local mode."
      );
      setStatus(await api.status());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save token");
    }
  }

  return (
    <section>
      <header className="page-head">
        <div>
          <h2>Settings</h2>
          <p>Connect Google Calendar MCP and review integration status.</p>
        </div>
      </header>
      {error && <p className="banner error">{error}</p>}
      {notice && <p className="banner ok">{notice}</p>}
      <article className="panel">
        <h3>Current status</h3>
        <p>LLM: {status?.llm_configured ? "configured" : "missing key"}</p>
        <p>Calendar MCP: {status?.calendar_mcp_connected ? "connected" : "local fallback"}</p>
        <p>MCP URL: {status?.calendar_mcp_url}</p>
        <p>WhatsApp provider: {status?.whatsapp_provider}</p>
        <p>Timezone: {status?.timezone}</p>
      </article>
      <form className="form-grid" onSubmit={saveToken} style={{ marginTop: "1rem" }}>
        <label className="span-2">
          Google Calendar access token
          <input
            type="password"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="ya29...."
          />
        </label>
        <button className="btn primary" type="submit">
          Save token
        </button>
      </form>
      <article className="panel" style={{ marginTop: "1rem" }}>
        <h3>How calendar sync works</h3>
        <p>
          With a token, create/update/delete call the official Calendar MCP at
          calendarmcp.googleapis.com. Attendees are sent as invitees. Without a token, events
          stay in SQLite and free-slot suggestions use local busy times.
        </p>
      </article>
      <article className="panel" style={{ marginTop: "1rem" }}>
        <h3>Calendar lookup</h3>
        <p className="muted">List, search, suggest times, or respond to an invitation.</p>
        <div className="toolbar">
          <input
            placeholder="Search events"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button
            className="btn ghost"
            onClick={async () => {
              setError("");
              try {
                const data = query.trim()
                  ? await api.searchCalendar(query.trim())
                  : await api.calendarEvents();
                setCalendarResult(JSON.stringify(data, null, 2));
              } catch (err) {
                setError(err instanceof Error ? err.message : "Calendar lookup failed");
              }
            }}
          >
            Search
          </button>
          <button
            className="btn ghost"
            onClick={async () => {
              setError("");
              try {
                const tomorrow = new Date();
                tomorrow.setDate(tomorrow.getDate() + 1);
                const pad = (n: number) => String(n).padStart(2, "0");
                const day = `${tomorrow.getFullYear()}-${pad(tomorrow.getMonth() + 1)}-${pad(tomorrow.getDate())}`;
                setCalendarResult(JSON.stringify(await api.freeSlots(day), null, 2));
              } catch (err) {
                setError(err instanceof Error ? err.message : "Free slot lookup failed");
              }
            }}
          >
            Free slots tomorrow
          </button>
        </div>
        <div className="toolbar">
          <input
            placeholder="Calendar event id"
            value={inviteId}
            onChange={(e) => setInviteId(e.target.value)}
          />
          <button
            className="btn primary"
            onClick={async () => {
              if (!inviteId.trim()) return;
              setError("");
              try {
                setCalendarResult(
                  JSON.stringify(await api.respondInvite(inviteId.trim(), "accepted"), null, 2)
                );
              } catch (err) {
                setError(err instanceof Error ? err.message : "Invite response failed");
              }
            }}
          >
            Accept invite
          </button>
        </div>
        {calendarResult && <pre className="preview">{calendarResult}</pre>}
      </article>
    </section>
  );
}

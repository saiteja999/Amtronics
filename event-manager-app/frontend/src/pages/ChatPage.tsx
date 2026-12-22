import { useState, type FormEvent } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { api } from "../api";
import type { ChatResponse } from "../types";

type Msg = { role: "user" | "assistant"; content: string; meta?: ChatResponse };

const samples = [
  "Schedule a meeting tomorrow at 3pm with john@example.com",
  "What’s free on Friday afternoon?",
  "Suggest catering for a 50-person birthday party",
  "Send a WhatsApp reminder to the caterer about tomorrow’s event",
];

export default function ChatPage() {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function send(text: string) {
    const message = text.trim();
    if (!message || loading) return;
    setInput("");
    setError("");
    const history = messages.map((m) => ({ role: m.role, content: m.content }));
    setMessages((prev) => [...prev, { role: "user", content: message }]);
    setLoading(true);
    try {
      const data = await api.chat(message, history);
      setMessages((prev) => [...prev, { role: "assistant", content: data.answer, meta: data }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Chat failed");
    } finally {
      setLoading(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    send(input);
  }

  return (
    <section className="chat-page">
      <header className="page-head">
        <div>
          <h2>AI assistant</h2>
          <p>Natural language for events, free time, vendor ideas, and WhatsApp follow-ups.</p>
        </div>
      </header>
      <div className="sample-row">
        {samples.map((sample) => (
          <button key={sample} className="chip-btn" onClick={() => send(sample)} disabled={loading}>
            {sample}
          </button>
        ))}
      </div>
      {error && <p className="banner error">{error}</p>}
      <div className="chat-log">
        {messages.map((msg, idx) => (
          <article key={idx} className={`bubble ${msg.role}`}>
            {msg.role === "assistant" ? (
              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                {msg.content.replace(/<br\s*\/?>/gi, "\n")}
              </ReactMarkdown>
            ) : (
              msg.content
            )}
            {msg.meta?.suggested_vendors?.length ? (
              <div className="suggest-list">
                {msg.meta.suggested_vendors.map((vendor) => (
                  <p key={String(vendor.id)}>
                    <strong>{String(vendor.name)}</strong> · {String(vendor.category)} ·{" "}
                    {String(vendor.rating)} / 5
                  </p>
                ))}
              </div>
            ) : null}
            {msg.meta?.suggested_events?.length ? (
              <div className="suggest-list">
                {msg.meta.suggested_events.map((event, i) => (
                  <p key={`${String(event.id)}-${i}`}>
                    <strong>{String(event.title || "Event")}</strong>
                    {event.start_time ? ` · ${String(event.start_time)}` : ""}
                  </p>
                ))}
              </div>
            ) : null}
            {msg.meta?.tool_calls?.length ? (
              <details>
                <summary>{msg.meta.tool_calls.length} tool calls</summary>
                {msg.meta.tool_calls.map((call, i) => (
                  <pre key={i}>
                    {call.name}
                    {"\n"}
                    {call.result}
                  </pre>
                ))}
              </details>
            ) : null}
          </article>
        ))}
        {loading && <p className="muted">Working...</p>}
      </div>
      <form className="composer" onSubmit={onSubmit}>
        <textarea
          rows={2}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask to schedule, find a slot, suggest vendors, or send WhatsApp..."
        />
        <button className="btn primary" disabled={loading || !input.trim()}>
          Send
        </button>
      </form>
    </section>
  );
}

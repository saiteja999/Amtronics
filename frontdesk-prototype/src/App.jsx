import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

const SAMPLE_PROMPTS = [
  "What’s on my calendar today and which meetings need prep?",
  "List warm leads that haven’t been followed up in 5 days",
  "Draft a polite invoice reminder for overdue clients",
  "Give me a one-morning office status across sales, finance, and HR",
  "Create an onboarding checklist for Taylor Brooks starting Monday",
];

const FLOW_SNIPPET = `// 1) User asks in natural language
const message = "List warm leads not touched in 5 days";

// 2) Groq LLM chooses tools (function calling)
const completion = await groq.chat.completions.create({
  model: "openai/gpt-oss-20b",
  messages: [...history, { role: "user", content: message }],
  tools: MCP_STYLE_TOOLS, // calendar, crm, invoices, payroll...
  tool_choice: "auto",
});

// 3) Run the chosen mock MCP tool(s)
for (const call of completion.tool_calls) {
  const result = runTool(call.name, call.arguments);
  // e.g. crm_list_stale_leads({ min_days_since_touch: 5 })
}

// 4) LLM writes the final answer from tool results
// Swap runTool() bodies later for real HubSpot / Google MCP servers.`;

function ToolTrace({ toolCalls }) {
  if (!toolCalls?.length) return null;
  return (
    <details className="tools" open>
      <summary>
        Live LLM tool calls · {toolCalls.length} function
        {toolCalls.length > 1 ? "s" : ""} invoked
      </summary>
      <p className="tools-note">
        Not a canned reply. The model selected these tools for your question, then
        we ran mock MCP-style functions and fed the results back.
      </p>
      {toolCalls.map((tc, i) => (
        <div className="tool-item" key={`${tc.name}-${i}`}>
          <strong>
            {i + 1}. <code>{tc.name}</code>
          </strong>
          {tc.arguments && Object.keys(tc.arguments).length > 0 && (
            <pre>{JSON.stringify(tc.arguments, null, 2)}</pre>
          )}
          <pre>{tc.result}</pre>
        </div>
      ))}
    </details>
  );
}

function KnowMoreModal({ open, onClose }) {
  if (!open) return null;
  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="know-more-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-top">
          <p className="modal-kicker">Beyond the demo</p>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        <h2 id="know-more-title">What a production AI Office OS can include</h2>
        <p className="modal-lead">
          This prototype shows the agent + MCP-tool pattern. Clients usually buy the
          production version with live systems and controls.
        </p>
        <ul className="modal-list">
          <li>Live OAuth to real MCP servers (HubSpot, Google, QuickBooks, Gusto, Slack)</li>
          <li>Approval gates before send / write actions</li>
          <li>Custom branding and system prompts</li>
          <li>Morning digest via Slack or email</li>
          <li>Multi-tenant hosting and analytics</li>
        </ul>
        <a className="modal-cta" href="mailto:your-email@example.com">
          Contact for a custom build
        </a>
      </div>
    </div>
  );
}

function HowItWorks({ onTryDemo }) {
  return (
    <div className="how-panel">
      <div className="how-hero">
        <p className="how-kicker">Not static screenshots</p>
        <h2>LLM + function calling on mock MCP tools</h2>
        <p>
          Office data in this demo is mocked so we do not need live OAuth yet. The
          important part is real: each question goes to <strong>Groq</strong>, the
          model <strong>chooses which tools to call</strong>, we execute those mock
          functions, and the model writes the answer from the tool results - the same
          pattern as wiring real MCP servers later.
        </p>
      </div>

      <div className="how-steps">
        <article>
          <span>01</span>
          <h3>You ask</h3>
          <p>Natural language like “draft an invoice reminder” or “morning status”.</p>
        </article>
        <article>
          <span>02</span>
          <h3>LLM picks tools</h3>
          <p>Function calling decides e.g. <code>invoices_draft_reminder</code>.</p>
        </article>
        <article>
          <span>03</span>
          <h3>Mock MCP runs</h3>
          <p>We execute the tool against seed office data (calendar, CRM, AR…).</p>
        </article>
        <article>
          <span>04</span>
          <h3>Answer grounded</h3>
          <p>The model returns a briefing from tool output - expandable under each reply.</p>
        </article>
      </div>

      <div className="how-code-block">
        <div className="how-code-top">
          <strong>How the agent loop works</strong>
          <span>server/agent.mjs</span>
        </div>
        <pre>
          <code>{FLOW_SNIPPET}</code>
        </pre>
      </div>

      <div className="how-grid">
        <div>
          <h3>What is mocked</h3>
          <ul>
            <li>Calendar / inbox seed records</li>
            <li>CRM leads and invoice rows</li>
            <li>Payroll blockers + onboarding checklist</li>
          </ul>
        </div>
        <div>
          <h3>What is real</h3>
          <ul>
            <li>Groq chat completions API</li>
            <li>Tool / function-call routing per query</li>
            <li>Visible tool traces under each answer</li>
          </ul>
        </div>
        <div>
          <h3>Swap to real MCP</h3>
          <ul>
            <li>HubSpot / Salesforce for CRM</li>
            <li>Google Workspace for calendar + mail</li>
            <li>QuickBooks, Gusto, Slack, Zapier/n8n</li>
          </ul>
        </div>
      </div>

      <div className="how-cta-row">
        <button type="button" className="primary-btn" onClick={onTryDemo}>
          Try the live demo
        </button>
        <p>Ask something, then open “Live LLM tool calls” under the reply.</p>
      </div>
    </div>
  );
}

export default function App() {
  const [tab, setTab] = useState("demo");
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorBanner, setErrorBanner] = useState("");
  const [knowMoreOpen, setKnowMoreOpen] = useState(false);
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  async function sendMessage(raw) {
    const text = (raw ?? input).trim();
    if (!text || loading) return;

    setTab("demo");
    setInput("");
    setErrorBanner("");
    const history = messages
      .filter((m) => m.role === "user" || m.role === "assistant")
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, { role: "user", content: text }]);
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, history }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Request failed");

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: data.answer,
          tool_calls: data.tool_calls || [],
        },
      ]);
    } catch (err) {
      const msg = err.message || "Something went wrong";
      setErrorBanner(msg);
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: `Sorry - ${msg}`, error: true },
      ]);
    } finally {
      setLoading(false);
    }
  }

  function onSubmit(e) {
    e.preventDefault();
    sendMessage();
  }

  function clearChat() {
    setMessages([]);
    setErrorBanner("");
  }

  return (
    <div className="app-shell">
      <aside className="side-panel">
        <p className="eyebrow">Service · Back office</p>
        <h1 className="brand">Frontdesk</h1>
        <p className="tagline">
          One AI agent across calendar, CRM, invoices, payroll, and inbox - through
          MCP-style tools you can later swap for HubSpot, Google, QuickBooks, Gusto.
        </p>

        <div className="side-section">
          <h2>Try asking</h2>
          <div className="prompt-list">
            {SAMPLE_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                className="prompt-btn"
                disabled={loading || tab !== "demo"}
                onClick={() => sendMessage(prompt)}
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>

        <div className="side-actions">
          <button type="button" className="ghost-btn" onClick={clearChat}>
            Clear chat
          </button>
          <button
            type="button"
            className="ghost-btn"
            onClick={() => setTab("how")}
          >
            How it works
          </button>
        </div>
      </aside>

      <main className="chat-panel">
        <header className="chat-header">
          <div className="view-tabs" role="tablist" aria-label="Frontdesk views">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "demo"}
              className={`view-tab${tab === "demo" ? " active" : ""}`}
              onClick={() => setTab("demo")}
            >
              Live demo
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "how"}
              className={`view-tab${tab === "how" ? " active" : ""}`}
              onClick={() => setTab("how")}
            >
              How it works
            </button>
          </div>

          {tab === "demo" ? (
            <>
              <h1>Run the whole office, not just the CRM tab.</h1>
              <p>
                Ask in plain language. A live LLM decides which mock MCP tools to call,
                then answers from those results - expand the tool trace under each reply.
              </p>
              <div className="status-row">
                <span className="chip ok">Live Groq function calling</span>
                <span className="chip">Mock MCP tools</span>
                <span className="chip">Not static data dumps</span>
              </div>
            </>
          ) : (
            <>
              <h1>See the agent pattern, not fake screens.</h1>
              <p>
                This tab explains why the demo is not hard-coded answers - and how fast
                it becomes production with real MCP servers.
              </p>
            </>
          )}
        </header>

        {tab === "how" ? (
          <HowItWorks onTryDemo={() => setTab("demo")} />
        ) : (
          <>
            <div className="messages">
              {messages.length === 0 && !loading && (
                <div className="empty-state">
                  <h2>Your morning desk is ready</h2>
                  <p>
                    Pick a sample on the left, or ask about today’s meetings, stale leads,
                    overdue invoices, or a new-hire checklist. Then open the tool trace
                    to see the LLM’s function calls.
                  </p>
                </div>
              )}

              {messages.map((m, idx) => (
                <div
                  key={`${m.role}-${idx}`}
                  className={`msg ${m.role}${m.error ? " error" : ""}`}
                >
                  <div className={`bubble${m.role === "assistant" ? " md" : ""}`}>
                    {m.role === "assistant" ? (
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown>
                    ) : (
                      m.content
                    )}
                  </div>
                  <ToolTrace toolCalls={m.tool_calls} />
                </div>
              ))}

              {loading && (
                <div className="typing" aria-label="Thinking">
                  <span />
                  <span />
                  <span />
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            <div className="demo-banner">
              <div className="demo-banner-copy">
                <span className="demo-badge">Demo</span>
                <p>
                  This is a portfolio prototype. Explore what we can build for your office tools.
                </p>
              </div>
              <button
                type="button"
                className="demo-banner-btn"
                onClick={() => setKnowMoreOpen(true)}
              >
                Know more
              </button>
            </div>

            <form className="composer" onSubmit={onSubmit}>
              {errorBanner && (
                <p style={{ margin: "0 0 0.55rem", color: "var(--danger)", fontSize: "0.85rem" }}>
                  {errorBanner}
                </p>
              )}
              <div className="composer-box">
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      sendMessage();
                    }
                  }}
                  placeholder="Ask Frontdesk about calendar, leads, invoices, payroll…"
                  disabled={loading}
                  rows={2}
                />
                <button className="primary-btn" type="submit" disabled={loading || !input.trim()}>
                  {loading ? "Working…" : "Send"}
                </button>
              </div>
            </form>
          </>
        )}
      </main>

      <KnowMoreModal open={knowMoreOpen} onClose={() => setKnowMoreOpen(false)} />
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

/**
 * Read the selected file in the browser and return only the base64 payload.
 * The server expects base64 because JSON cannot carry raw PDF bytes cleanly.
 */
function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      // FileReader returns a data URL like "data:application/pdf;base64,...."
      const base64 = result.includes(",") ? result.split(",")[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsDataURL(file);
  });
}

/**
 * Show the chunks that retrieval returned for one answer.
 * This is the "R" in RAG: the human can see which passages were used.
 */
function Sources({ sources }) {
  if (!sources?.length) return null;
  return (
    <details className="sources">
      <summary>Retrieved context ({sources.length})</summary>
      {sources.map((src, i) => (
        <div className="source-item" key={src.id || i}>
          <strong>
            Chunk {i + 1}
            {src.similarity != null ? ` · similarity ${Number(src.similarity).toFixed(3)}` : ""}
          </strong>
          <div>{src.content}</div>
        </div>
      ))}
    </details>
  );
}

/** Pitch modal for production features beyond this demo. */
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
        <h2 id="know-more-title">What a production Document Q&A bot can include</h2>
        <p className="modal-lead">
          This prototype shows upload-to-chat RAG. Clients usually buy the production
          version with multi-doc knowledge bases and polish.
        </p>
        <ul className="modal-list">
          <li>Multi-document knowledge bases</li>
          <li>Source citations with page numbers</li>
          <li>Custom branding and system prompts</li>
          <li>Login + multi-tenant hosting</li>
          <li>Embeddable website widget</li>
          <li>Analytics on most-asked questions</li>
        </ul>
        <a className="modal-cta" href="mailto:your-email@example.com">
          Contact for a custom build
        </a>
      </div>
    </div>
  );
}

export default function App() {
  // File picker value. Not sent until the user clicks Process document.
  const [file, setFile] = useState(null);
  // Result of a successful ingest: document_id, filename, chunk_count.
  const [doc, setDoc] = useState(null);
  // Chat history for this browser session only.
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [ingesting, setIngesting] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorBanner, setErrorBanner] = useState("");
  const [knowMoreOpen, setKnowMoreOpen] = useState(false);
  const bottomRef = useRef(null);

  // Keep the latest message in view as the conversation grows.
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  /**
   * INGEST: upload -> extract -> chunk -> embed -> store.
   * The browser never talks to Groq or Supabase. It only posts to /api/ingest.
   */
  async function processDocument() {
    if (!file || ingesting) return;
    setIngesting(true);
    setErrorBanner("");
    try {
      const base64 = await fileToBase64(file);
      const res = await fetch("/api/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: file.name,
          base64,
          // If a document is already loaded, the server deletes it first.
          previous_document_id: doc?.document_id || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Ingest failed");
      setDoc(data);
      // A new document means a new knowledge base, so wipe the old chat.
      setMessages([]);
    } catch (err) {
      setErrorBanner(err.message || "Ingest failed");
    } finally {
      setIngesting(false);
    }
  }

  /**
   * ASK: embed the question, retrieve nearest chunks, generate from those chunks only.
   */
  async function sendMessage(raw) {
    const text = (raw ?? input).trim();
    if (!text || loading || !doc?.document_id) return;

    setInput("");
    setErrorBanner("");
    // Show the user message immediately, then wait for the model.
    setMessages((prev) => [...prev, { role: "user", content: text }]);
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: text,
          document_id: doc.document_id,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Chat failed");

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: data.answer,
          // Keep retrieved chunks so Sources can display them under the answer.
          sources: data.sources || [],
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

  function clearChat() {
    setMessages([]);
    setErrorBanner("");
  }

  // Clears the UI session only. The next Process document still replaces storage.
  function clearDoc() {
    setDoc(null);
    setFile(null);
    setMessages([]);
    setErrorBanner("");
  }

  return (
    <div className="app-shell">
      <aside className="side-panel">
        <p className="eyebrow">Document Q&A</p>
        <h1 className="brand">Knowledge Base</h1>
        <p className="tagline">
          Upload a PDF or TXT, then ask questions. Answers stay grounded in your
          document - a clear freelancing demo for manuals, policies, and support docs.
        </p>

        <div className="side-section">
          <h2>Upload</h2>
          <div className="upload-box">
            <input
              type="file"
              accept=".pdf,.txt,application/pdf,text/plain"
              disabled={ingesting}
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
            {file && <p className="upload-meta">Selected: {file.name}</p>}
          </div>

          <div className="side-actions">
            <button
              type="button"
              className="primary-btn"
              disabled={!file || ingesting}
              onClick={processDocument}
            >
              {ingesting ? "Processing…" : "Process document"}
            </button>
            <button type="button" className="ghost-btn" onClick={clearChat} disabled={!messages.length}>
              Clear chat
            </button>
            <button type="button" className="ghost-btn" onClick={clearDoc} disabled={!doc && !file}>
              Clear doc
            </button>
          </div>

          {doc && (
            <div className="doc-card">
              <strong>{doc.filename}</strong>
              <span>
                {doc.chunk_count} chunks indexed
                {doc.char_count ? ` · ${doc.char_count.toLocaleString()} chars` : ""}
              </span>
            </div>
          )}
        </div>

      </aside>

      <main className="chat-panel">
        <header className="chat-header">
          <h1>Ask your document.</h1>
          <p>
            Upload in the sidebar, process it, then chat. Answers come only from the
            uploaded content.
          </p>
          <div className="status-row">
            <span className={`chip${doc ? " ok" : ""}`}>
              {doc ? "Document ready" : "No document loaded"}
            </span>
            <span className="chip">Supabase + pgvector</span>
            <span className="chip">Groq · server-side keys</span>
          </div>
        </header>

        <div className="messages">
          {!doc && !messages.length && !loading && (
            <div className="empty-state">
              <h2>Your assistant starts with a file</h2>
              <p>Process a PDF or TXT first, then ask anything about what’s inside.</p>
            </div>
          )}

          {doc && !messages.length && !loading && (
            <div className="empty-state">
              <h2>Ready when you are</h2>
              <p>
                Try: “Summarize this document” or ask about a specific policy, section, or
                definition.
              </p>
            </div>
          )}

          {messages.map((m, idx) => (
            <div
              key={`${m.role}-${idx}`}
              className={`msg ${m.role}${m.error ? " error" : ""}`}
            >
              <div className={`bubble${m.role === "assistant" ? " md" : ""}`}>
                {/* Assistant replies may contain markdown (lists, bold, tables). */}
                {m.role === "assistant" ? (
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown>
                ) : (
                  m.content
                )}
              </div>
              <Sources sources={m.sources} />
            </div>
          ))}

          {(loading || ingesting) && (
            <div className="typing" aria-label="Working">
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
              This is a portfolio prototype. Explore what we can build for your docs.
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

        <form
          className="composer"
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
        >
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
                // Enter sends. Shift+Enter keeps a newline.
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage();
                }
              }}
              placeholder={
                doc
                  ? "Ask a question about the document…"
                  : "Process a document first to start chatting"
              }
              disabled={loading || !doc}
              rows={2}
            />
            <button
              className="primary-btn"
              type="submit"
              disabled={loading || !doc || !input.trim()}
            >
              {loading ? "Working…" : "Send"}
            </button>
          </div>
        </form>
      </main>

      <KnowMoreModal open={knowMoreOpen} onClose={() => setKnowMoreOpen(false)} />
    </div>
  );
}

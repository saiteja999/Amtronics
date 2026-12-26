# Document Q&A / Knowledge Base Chatbot (React + Netlify)

Upload a **PDF or TXT** → chunk + embed → store in **Supabase pgvector** → chat with
**Groq**. Answers are grounded only in that document, not in ChatGPT-style global knowledge.

Primary UI is **React** (same deploy pattern as Frontdesk). Legacy Streamlit files
(`app.py`, `rag.py`, `db.py`) remain for reference.

Want the concepts first? Start with the [RAG handbook](docs/README.md). It is written
for people using the app: what an LLM does, what RAG stands for, and why answers
should come from the uploaded document.

---

## Local run

```bash
cd rag-chatbot-prototype
npm install
# .env should already have GROQ_API_KEY, SUPABASE_URL, SUPABASE_KEY
npm run dev
```

Open [http://localhost:5174](http://localhost:5174).

First ingest downloads the embedding model (`Xenova/all-MiniLM-L6-v2`, 384-dim) - may take 1-2 minutes once.

You can upload a chapter from [`docs/`](docs/README.md) as a `.txt` if you want to quiz the bot on RAG itself.

---

## Deploy to Netlify (safe keys)

1. Import the repo in Netlify (base dir `rag-chatbot-prototype` if monorepo)
2. Build: `npm run build` · Publish: `dist` · Functions: `netlify/functions`
3. Set environment variables:
   - `GROQ_API_KEY`
   - `SUPABASE_URL`
   - `SUPABASE_KEY` (anon key; schema grants must allow insert/select)
4. Deploy

```text
React (static)
  → POST /api/ingest  (parse, embed, Supabase)
  → POST /api/chat    (retrieve + Groq)
```

Keys never ship to the browser.

**Note:** Free Netlify function timeouts can be tight for large PDFs + cold embedding
loads. For big demos, keep using local `npm run dev`, or raise function timeout / use a
Node host. Small TXT/PDF demos usually work.

---

## Supabase

If tables aren’t set up yet, run [`supabase/schema.sql`](supabase/schema.sql) in the
SQL Editor (includes grants for `anon`).

---

## Code map

| File | What it does |
| --- | --- |
| `src/App.jsx` | Upload, chat, and retrieved-context UI |
| `server/rag.mjs` | Chunk, ingest, prompt, Groq answer |
| `server/embed.mjs` | Local MiniLM embeddings |
| `server/db.mjs` | Supabase storage and vector search |
| `vite.config.js` | Local `/api/ingest` and `/api/chat` |
| `netlify/functions/` | Same API for production |
| `docs/` | Chapter-by-chapter RAG handbook |

Comments in those files explain each step of the RAG loop.

---

## Freelancing pitch

**Document Q&A / Knowledge Base Chatbot** - upload manuals, policies, or support docs
and get an AI assistant on your content.

Paid upgrades: multi-doc, page citations, branding, login/multi-tenant, embeddable widget, analytics.

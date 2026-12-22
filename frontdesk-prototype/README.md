# Frontdesk - AI Office OS (React + Netlify)

Attractive React chat UI for the **“Run the whole office, not just the CRM tab”** demo.
The agent calls **simulated MCP tools** (calendar, CRM, invoices, payroll, inbox). Groq
keys stay **server-side** - never in the browser.

---

## Local run

```bash
cd frontdesk-prototype
npm install
# Ensure .env has GROQ_API_KEY=...
npm run dev
```

Open [http://localhost:5173](http://localhost:5173).

Use the **How it works** tab to show visitors that answers come from live Groq
function calling on mock MCP-style tools (not hard-coded static screens).

Vite serves the React app and a local `/api/chat` middleware that uses the same agent
as the Netlify function.

---

## Deploy to Netlify (safe keys)

1. Push this folder (or the repo) to GitHub
2. Netlify → **Add new site** → import the repo  
   - Base directory: `frontdesk-prototype` (if monorepo)  
   - Build command: `npm run build`  
   - Publish directory: `dist`  
   - Functions directory: `netlify/functions` (already in `netlify.toml`)
3. **Site settings → Environment variables** → add:
   - `GROQ_API_KEY` = your Groq key
4. Deploy

Visitors open your Netlify URL. The browser only calls `/api/chat`; the function reads
`GROQ_API_KEY` from Netlify env.

```text
React (static on Netlify)
   → POST /api/chat
      → Netlify Function
         → Groq + simulated MCP tools
```

No always-on server required.

---

## Project layout

```
frontdesk-prototype/
├── src/                 # React UI
├── server/              # Agent + simulated MCP tools (Node)
├── netlify/functions/   # Production /api/chat
├── netlify.toml
├── vite.config.js       # Dev server + /api/chat middleware
└── .env                 # GROQ_API_KEY (local only; gitignored)
```

Legacy Streamlit files (`app.py`, `agent.py`, `tools/`) remain for reference but the
primary demo is React.

---

## Freelancing pitch

Same as before: AI Office OS that talks to existing tools via MCP. Demo today with
simulated tools; paid work swaps in HubSpot, Google Workspace, QuickBooks, Gusto, Slack.

# Lumen - AI Event Manager

React + FastAPI app for events, vendors, Google Calendar MCP, WhatsApp follow-ups, and an AI assistant.

## What it does

- Event CRUD with SQLite, list/day views, vendor assignment
- Vendor directory with search, category filter, and linked events
- AI chat that calls tools to schedule events, suggest free slots, recommend vendors, and send WhatsApp
- Google Calendar MCP client (`https://calendarmcp.googleapis.com/mcp/v1`) when an access token is saved
- WhatsApp via Twilio when credentials exist, otherwise demo-mode logging with sent/failed status

Without a Calendar token or Twilio keys, the app still runs locally and labels those integrations clearly.

## Run locally

Terminal 1 - API:

```bash
cd event-manager-app/backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# add GROQ_API_KEY (or OPENAI_API_KEY)
uvicorn app.main:app --reload --port 8000
```

Terminal 2 - UI:

```bash
cd event-manager-app/frontend
npm install
npm run dev
```

Open [http://localhost:5175](http://localhost:5175).

## Optional integrations

**Google Calendar MCP**

1. Create a Google Cloud OAuth client with Calendar scopes
2. Obtain a user access token
3. Paste it in Settings, or set `GOOGLE_CALENDAR_ACCESS_TOKEN` in `backend/.env`

Creating an event with attendees then calls MCP `create_event` so Google can send invites. The returned id is stored as `calendar_event_id`.

**WhatsApp (Twilio)**

Set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_WHATSAPP_FROM`. Recipients must be reachable on WhatsApp (sandbox join for Twilio testing).

## Sample AI prompts

- Schedule a meeting tomorrow at 3pm with john@example.com
- What's free on Friday afternoon?
- Suggest catering for a 50-person birthday party
- Send a WhatsApp reminder to the caterer about tomorrow's event

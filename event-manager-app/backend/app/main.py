from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.db import Base, SessionLocal, engine
from app.routers import calendar, chat, contacts, events, vendors, whatsapp
from app.services.seed import seed_if_empty

load_dotenv()

Base.metadata.create_all(bind=engine)
with SessionLocal() as db:
    seed_if_empty(db)

app = FastAPI(title="AI Event Manager", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5175", "http://127.0.0.1:5175"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(events.router)
app.include_router(vendors.router)
app.include_router(contacts.router)
app.include_router(whatsapp.router)
app.include_router(calendar.router)
app.include_router(chat.router)


@app.get("/api/health")
def health():
    return {"ok": True}

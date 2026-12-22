from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db import get_db
from app.schemas import ChatRequest
from app.services.ai import run_agent

router = APIRouter(prefix="/api/chat", tags=["chat"])


@router.post("")
async def chat(payload: ChatRequest, db: Session = Depends(get_db)):
    try:
        return await run_agent(db, payload.message.strip(), payload.history)
    except Exception as exc:  # noqa: BLE001
        detail = str(exc)
        status = 429 if "429" in detail or "rate_limit" in detail else 500
        raise HTTPException(status_code=status, detail=detail) from exc

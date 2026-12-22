from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Event, Vendor, WhatsAppMessage
from app.schemas import WhatsAppPreviewRequest, WhatsAppSendRequest
from app.services.whatsapp import (
    phones_for_event_attendees,
    render_template,
    send_whatsapp,
    whatsapp_provider,
)

router = APIRouter(prefix="/api/whatsapp", tags=["whatsapp"])


@router.get("/messages")
def list_messages(db: Session = Depends(get_db)):
    rows = db.query(WhatsAppMessage).order_by(WhatsAppMessage.created_at.desc()).limit(100).all()
    return [
        {
            "id": row.id,
            "to_name": row.to_name,
            "to_phone": row.to_phone,
            "body": row.body,
            "template_key": row.template_key,
            "event_id": row.event_id,
            "vendor_id": row.vendor_id,
            "status": row.status,
            "provider": row.provider,
            "error": row.error,
            "created_at": row.created_at.isoformat(),
        }
        for row in rows
    ]


@router.post("/preview")
def preview_message(payload: WhatsAppPreviewRequest, db: Session = Depends(get_db)):
    event = db.get(Event, payload.event_id) if payload.event_id else None
    vendor = db.get(Vendor, payload.vendor_id) if payload.vendor_id else None
    name = (vendor.contact_person if vendor else "") or "there"
    body = render_template(
        payload.template_key,
        name=name,
        event=event,
        vendor=vendor,
        extra=payload.extra,
    )
    return {"body": body, "provider": whatsapp_provider()}


@router.post("/send")
def send_message(payload: WhatsAppSendRequest, db: Session = Depends(get_db)):
    event = db.get(Event, payload.event_id) if payload.event_id else None
    vendor = db.get(Vendor, payload.vendor_id) if payload.vendor_id else None
    results = []

    if payload.audience == "attendees":
        if not event:
            raise HTTPException(status_code=400, detail="event_id is required")
        recipients = phones_for_event_attendees(db, event)
        if not recipients:
            raise HTTPException(
                status_code=400,
                detail="No attendee phones found. Add contacts with matching emails.",
            )
        for name, phone in recipients:
            body = payload.body or render_template(
                payload.template_key if payload.template_key != "custom" else "attendee_reminder",
                name=name,
                event=event,
            )
            row = send_whatsapp(
                db,
                to_phone=phone,
                to_name=name,
                body=body,
                template_key=payload.template_key,
                event_id=event.id,
            )
            results.append({"id": row.id, "to_phone": row.to_phone, "status": row.status, "provider": row.provider})
        return {"results": results}

    if payload.audience == "vendor":
        if not vendor:
            raise HTTPException(status_code=400, detail="vendor_id is required")
        body = payload.body or render_template(
            payload.template_key if payload.template_key != "custom" else "vendor_followup",
            name=vendor.contact_person or vendor.name,
            event=event,
            vendor=vendor,
        )
        row = send_whatsapp(
            db,
            to_phone=payload.to_phone or vendor.phone,
            to_name=payload.to_name or vendor.contact_person or vendor.name,
            body=body,
            template_key=payload.template_key,
            event_id=event.id if event else None,
            vendor_id=vendor.id,
        )
        return {
            "id": row.id,
            "status": row.status,
            "provider": row.provider,
            "error": row.error,
            "body": row.body,
        }

    if not payload.to_phone or not payload.body:
        raise HTTPException(status_code=400, detail="to_phone and body are required")
    row = send_whatsapp(
        db,
        to_phone=payload.to_phone,
        to_name=payload.to_name,
        body=payload.body,
        template_key=payload.template_key,
        event_id=payload.event_id,
        vendor_id=payload.vendor_id,
    )
    return {
        "id": row.id,
        "status": row.status,
        "provider": row.provider,
        "error": row.error,
        "body": row.body,
    }

from __future__ import annotations

import os
import re

from sqlalchemy.orm import Session

from app.models import Contact, Event, Vendor, WhatsAppMessage

TEMPLATES = {
    "attendee_reminder": (
        "Hi {name}, a reminder for {title} on {when} at {location}. "
        "Reply if you need anything. See you there."
    ),
    "vendor_followup": (
        "Hi {name}, following up on {title} ({when}). "
        "Please confirm delivery/setup details for {location}. Thank you."
    ),
    "thank_you": (
        "Hi {name}, thank you for being part of {title}. "
        "We would love a short note on how it went."
    ),
    "custom": "{body}",
}


def whatsapp_provider() -> str:
    if os.getenv("TWILIO_ACCOUNT_SID") and os.getenv("TWILIO_AUTH_TOKEN"):
        return "twilio"
    return "demo"


def _format_when(event: Event | None) -> str:
    if not event:
        return "the scheduled time"
    return event.start_time.strftime("%A, %b %d at %I:%M %p")


def render_template(
    template_key: str,
    *,
    name: str = "there",
    event: Event | None = None,
    vendor: Vendor | None = None,
    extra: str = "",
    body: str = "",
) -> str:
    template = TEMPLATES.get(template_key, TEMPLATES["custom"])
    text = template.format(
        name=name or (vendor.contact_person if vendor else "there") or "there",
        title=event.title if event else "your event",
        when=_format_when(event),
        location=(event.location if event and event.location else "the venue"),
        body=body or extra or "Quick follow-up from the events team.",
    )
    if extra and template_key != "custom":
        text = f"{text} {extra}".strip()
    return text


def _normalize_phone(phone: str) -> str:
    digits = re.sub(r"[^\d+]", "", phone or "")
    if digits and not digits.startswith("+"):
        digits = "+" + digits
    return digits


def _send_via_twilio(to_phone: str, body: str) -> tuple[str, str]:
    from twilio.rest import Client

    client = Client(os.environ["TWILIO_ACCOUNT_SID"], os.environ["TWILIO_AUTH_TOKEN"])
    from_number = os.getenv("TWILIO_WHATSAPP_FROM", "whatsapp:+14155238886")
    to_number = to_phone if to_phone.startswith("whatsapp:") else f"whatsapp:{to_phone}"
    message = client.messages.create(from_=from_number, to=to_number, body=body)
    status = "sent" if message.sid else "failed"
    return status, "" if status == "sent" else "Twilio did not return a message SID"


def send_whatsapp(
    db: Session,
    *,
    to_phone: str,
    to_name: str = "",
    body: str,
    template_key: str = "custom",
    event_id: int | None = None,
    vendor_id: int | None = None,
) -> WhatsAppMessage:
    phone = _normalize_phone(to_phone)
    provider = whatsapp_provider()
    status = "sent"
    error = ""

    if not phone:
        status = "failed"
        error = "Missing WhatsApp phone number"
    elif provider == "twilio":
        try:
            status, error = _send_via_twilio(phone, body)
        except Exception as exc:  # noqa: BLE001
            status = "failed"
            error = str(exc)
    else:
        # Demo mode still records delivery so the UI and AI can show tracking.
        status = "sent"
        error = "Demo mode: Twilio credentials not set, message stored but not delivered to WhatsApp."

    row = WhatsAppMessage(
        to_name=to_name,
        to_phone=phone,
        body=body,
        template_key=template_key,
        event_id=event_id,
        vendor_id=vendor_id,
        status=status,
        provider=provider,
        error=error,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def phones_for_event_attendees(db: Session, event: Event) -> list[tuple[str, str]]:
    emails = [e.strip().lower() for e in (event.attendees or "").split(",") if e.strip()]
    results: list[tuple[str, str]] = []
    for email in emails:
        contact = db.query(Contact).filter(Contact.email.ilike(email)).first()
        if contact and contact.phone:
            results.append((contact.name or email, contact.phone))
    return results

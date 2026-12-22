from datetime import datetime

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models import Event, EventVendor, Vendor
from app.schemas import EventCreate, EventOut, EventUpdate, VendorOut
from app.services import calendar_mcp


def vendor_to_out(vendor: Vendor) -> VendorOut:
    return VendorOut.model_validate(vendor)


def event_to_out(event: Event) -> EventOut:
    vendors = [vendor_to_out(link.vendor) for link in event.vendor_links]
    return EventOut(
        id=event.id,
        title=event.title,
        description=event.description or "",
        start_time=event.start_time,
        end_time=event.end_time,
        location=event.location or "",
        attendees=event.attendees or "",
        status=event.status or "draft",
        calendar_event_id=event.calendar_event_id,
        calendar_sync_status=event.calendar_sync_status or "local",
        vendors=vendors,
    )


def _set_vendors(db: Session, event: Event, vendor_ids: list[int]) -> None:
    event.vendor_links.clear()
    db.flush()
    for vendor_id in vendor_ids:
        vendor = db.get(Vendor, vendor_id)
        if not vendor:
            raise HTTPException(status_code=400, detail=f"Vendor {vendor_id} not found")
        event.vendor_links.append(EventVendor(event_id=event.id, vendor_id=vendor_id))


def list_events(db: Session) -> list[Event]:
    return db.query(Event).order_by(Event.start_time.asc()).all()


def get_event(db: Session, event_id: int) -> Event:
    event = db.get(Event, event_id)
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")
    return event


def create_event(db: Session, payload: EventCreate) -> Event:
    if payload.end_time <= payload.start_time:
        raise HTTPException(status_code=400, detail="end_time must be after start_time")
    event = Event(
        title=payload.title.strip(),
        description=payload.description,
        start_time=payload.start_time,
        end_time=payload.end_time,
        location=payload.location,
        attendees=payload.attendees,
        status=payload.status,
    )
    db.add(event)
    db.commit()
    db.refresh(event)
    if payload.vendor_ids:
        _set_vendors(db, event, payload.vendor_ids)
        db.commit()
        db.refresh(event)
    if payload.sync_calendar:
        calendar_mcp.sync_create_event(db, event)
    return event


def update_event(db: Session, event_id: int, payload: EventUpdate) -> Event:
    event = get_event(db, event_id)
    data = payload.model_dump(exclude_unset=True)
    vendor_ids = data.pop("vendor_ids", None)
    sync_calendar = data.pop("sync_calendar", True)
    for key, value in data.items():
        setattr(event, key, value)
    if event.end_time <= event.start_time:
        raise HTTPException(status_code=400, detail="end_time must be after start_time")
    event.updated_at = datetime.utcnow()
    if vendor_ids is not None:
        _set_vendors(db, event, vendor_ids)
    db.commit()
    db.refresh(event)
    if sync_calendar:
        calendar_mcp.sync_update_event(db, event)
    return event


def delete_event(db: Session, event_id: int) -> None:
    event = get_event(db, event_id)
    calendar_mcp.sync_delete_event(db, event)
    db.delete(event)
    db.commit()

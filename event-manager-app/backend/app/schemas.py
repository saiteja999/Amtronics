from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field, field_validator


class EventBase(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str = ""
    start_time: datetime
    end_time: datetime
    location: str = ""
    attendees: str = ""
    status: str = "draft"

    @field_validator("status")
    @classmethod
    def validate_status(cls, value: str) -> str:
        allowed = {"draft", "confirmed", "cancelled"}
        if value not in allowed:
            raise ValueError("status must be draft, confirmed, or cancelled")
        return value


class EventCreate(EventBase):
    vendor_ids: list[int] = []
    sync_calendar: bool = True


class EventUpdate(BaseModel):
    title: str | None = None
    description: str | None = None
    start_time: datetime | None = None
    end_time: datetime | None = None
    location: str | None = None
    attendees: str | None = None
    status: str | None = None
    vendor_ids: list[int] | None = None
    sync_calendar: bool = True

    @field_validator("status")
    @classmethod
    def validate_status(cls, value: str | None) -> str | None:
        if value is None:
            return value
        allowed = {"draft", "confirmed", "cancelled"}
        if value not in allowed:
            raise ValueError("status must be draft, confirmed, or cancelled")
        return value


class VendorOut(BaseModel):
    id: int
    name: str
    category: str
    contact_person: str
    email: str
    phone: str
    services: str
    pricing_notes: str
    rating: float
    notes: str
    website: str

    model_config = {"from_attributes": True}


class EventOut(EventBase):
    id: int
    calendar_event_id: str | None = None
    calendar_sync_status: str
    vendors: list[VendorOut] = []

    model_config = {"from_attributes": True}


class VendorBase(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    category: str = "other"
    contact_person: str = ""
    email: str = ""
    phone: str = ""
    services: str = ""
    pricing_notes: str = ""
    rating: float = Field(default=4.0, ge=1, le=5)
    notes: str = ""
    website: str = ""


class VendorCreate(VendorBase):
    pass


class VendorUpdate(BaseModel):
    name: str | None = None
    category: str | None = None
    contact_person: str | None = None
    email: str | None = None
    phone: str | None = None
    services: str | None = None
    pricing_notes: str | None = None
    rating: float | None = Field(default=None, ge=1, le=5)
    notes: str | None = None
    website: str | None = None


class ContactBase(BaseModel):
    name: str = ""
    email: str = ""
    phone: str = ""
    notes: str = ""


class ContactCreate(ContactBase):
    pass


class ContactOut(ContactBase):
    id: int
    model_config = {"from_attributes": True}


class ChatRequest(BaseModel):
    message: str = Field(min_length=1)
    history: list[dict[str, str]] = []


class WhatsAppSendRequest(BaseModel):
    to_phone: str = ""
    to_name: str = ""
    body: str = ""
    template_key: str = "custom"
    event_id: int | None = None
    vendor_id: int | None = None
    audience: str = "custom"  # custom | attendees | vendor


class WhatsAppPreviewRequest(BaseModel):
    template_key: str = "attendee_reminder"
    event_id: int | None = None
    vendor_id: int | None = None
    extra: str = ""


class CalendarTokenRequest(BaseModel):
    access_token: str = ""


class SettingsOut(BaseModel):
    llm_configured: bool
    calendar_mcp_connected: bool
    calendar_mcp_url: str
    whatsapp_provider: str
    timezone: str


class StructuredChatResponse(BaseModel):
    answer: str
    tool_calls: list[dict[str, Any]] = []
    suggested_events: list[dict[str, Any]] = []
    suggested_vendors: list[dict[str, Any]] = []
    actions: list[dict[str, Any]] = []

export type EventStatus = "draft" | "confirmed" | "cancelled";

export interface Vendor {
  id: number;
  name: string;
  category: string;
  contact_person: string;
  email: string;
  phone: string;
  services: string;
  pricing_notes: string;
  rating: number;
  notes: string;
  website: string;
}

export interface EventItem {
  id: number;
  title: string;
  description: string;
  start_time: string;
  end_time: string;
  location: string;
  attendees: string;
  status: EventStatus;
  calendar_event_id: string | null;
  calendar_sync_status: string;
  vendors: Vendor[];
}

export interface Contact {
  id: number;
  name: string;
  email: string;
  phone: string;
  notes: string;
}

export interface AppStatus {
  llm_configured: boolean;
  calendar_mcp_connected: boolean;
  calendar_mcp_url: string;
  whatsapp_provider: string;
  timezone: string;
}

export interface ChatResponse {
  answer: string;
  tool_calls: { name: string; arguments: Record<string, unknown>; result: string }[];
  suggested_events: Record<string, unknown>[];
  suggested_vendors: Record<string, unknown>[];
  actions: Record<string, unknown>[];
}

export interface WhatsAppLog {
  id: number;
  to_name: string;
  to_phone: string;
  body: string;
  template_key: string;
  event_id: number | null;
  vendor_id: number | null;
  status: string;
  provider: string;
  error: string;
  created_at: string;
}

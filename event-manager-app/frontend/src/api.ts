async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    ...init,
  });
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      detail = data.detail || data.error || detail;
    } catch {
      /* ignore */
    }
    throw new Error(typeof detail === "string" ? detail : JSON.stringify(detail));
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export const api = {
  status: () => request<import("./types").AppStatus>("/api/status"),
  events: () => request<import("./types").EventItem[]>("/api/events"),
  event: (id: number) => request<import("./types").EventItem>(`/api/events/${id}`),
  createEvent: (body: unknown) =>
    request<import("./types").EventItem>("/api/events", { method: "POST", body: JSON.stringify(body) }),
  updateEvent: (id: number, body: unknown) =>
    request<import("./types").EventItem>(`/api/events/${id}`, {
      method: "PUT",
      body: JSON.stringify(body),
    }),
  deleteEvent: (id: number) => request<void>(`/api/events/${id}`, { method: "DELETE" }),
  vendors: (q = "", category = "") =>
    request<import("./types").Vendor[]>(
      `/api/vendors?q=${encodeURIComponent(q)}&category=${encodeURIComponent(category)}`
    ),
  vendor: (id: number) => request<import("./types").Vendor>(`/api/vendors/${id}`),
  vendorEvents: (id: number) => request<import("./types").EventItem[]>(`/api/vendors/${id}/events`),
  createVendor: (body: unknown) =>
    request<import("./types").Vendor>("/api/vendors", { method: "POST", body: JSON.stringify(body) }),
  updateVendor: (id: number, body: unknown) =>
    request<import("./types").Vendor>(`/api/vendors/${id}`, {
      method: "PUT",
      body: JSON.stringify(body),
    }),
  deleteVendor: (id: number) => request<void>(`/api/vendors/${id}`, { method: "DELETE" }),
  contacts: () => request<import("./types").Contact[]>("/api/contacts"),
  createContact: (body: unknown) =>
    request<import("./types").Contact>("/api/contacts", { method: "POST", body: JSON.stringify(body) }),
  chat: (message: string, history: { role: string; content: string }[]) =>
    request<import("./types").ChatResponse>("/api/chat", {
      method: "POST",
      body: JSON.stringify({ message, history }),
    }),
  whatsappMessages: () => request<import("./types").WhatsAppLog[]>("/api/whatsapp/messages"),
  previewWhatsapp: (body: unknown) =>
    request<{ body: string; provider: string }>("/api/whatsapp/preview", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  sendWhatsapp: (body: unknown) =>
    request<unknown>("/api/whatsapp/send", { method: "POST", body: JSON.stringify(body) }),
  saveCalendarToken: (access_token: string) =>
    request<{ calendar_mcp_connected: boolean }>("/api/calendar/token", {
      method: "POST",
      body: JSON.stringify({ access_token }),
    }),
  freeSlots: (day: string) =>
    request<Record<string, unknown>>(`/api/calendar/free-slots?day=${encodeURIComponent(day)}`),
  calendarEvents: () => request<Record<string, unknown>>("/api/calendar/events"),
  searchCalendar: (query: string) =>
    request<Record<string, unknown>>(`/api/calendar/search?q=${encodeURIComponent(query)}`),
  respondInvite: (eventId: string, response: string) =>
    request<Record<string, unknown>>(
      `/api/calendar/respond?event_id=${encodeURIComponent(eventId)}&response=${encodeURIComponent(response)}`,
      { method: "POST" }
    ),
};

export function toLocalInput(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatWhen(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

import { useEffect, useState, type FormEvent } from "react";
import { api } from "../api";
import type { Contact, EventItem, Vendor, WhatsAppLog } from "../types";

export default function WhatsAppPage() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [logs, setLogs] = useState<WhatsAppLog[]>([]);
  const [eventId, setEventId] = useState<number | "">("");
  const [vendorId, setVendorId] = useState<number | "">("");
  const [template, setTemplate] = useState("attendee_reminder");
  const [preview, setPreview] = useState("");
  const [contact, setContact] = useState({ name: "", email: "", phone: "", notes: "" });
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function refresh() {
    const [e, v, c, m] = await Promise.all([
      api.events(),
      api.vendors(),
      api.contacts(),
      api.whatsappMessages(),
    ]);
    setEvents(e);
    setVendors(v);
    setContacts(c);
    setLogs(m);
  }

  useEffect(() => {
    refresh().catch((err: Error) => setError(err.message));
  }, []);

  async function makePreview() {
    const data = await api.previewWhatsapp({
      template_key: template,
      event_id: eventId || null,
      vendor_id: vendorId || null,
    });
    setPreview(data.body);
  }

  async function sendAttendees() {
    if (!eventId) return;
    setError("");
    try {
      await api.sendWhatsapp({
        audience: "attendees",
        event_id: eventId,
        template_key: template,
        body: preview,
      });
      setNotice("Attendee reminders recorded.");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Send failed");
    }
  }

  async function sendVendor() {
    if (!vendorId) return;
    setError("");
    try {
      await api.sendWhatsapp({
        audience: "vendor",
        vendor_id: vendorId,
        event_id: eventId || null,
        template_key: template === "attendee_reminder" ? "vendor_followup" : template,
        body: preview,
      });
      setNotice("Vendor follow-up recorded.");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Send failed");
    }
  }

  async function addContact(e: FormEvent) {
    e.preventDefault();
    await api.createContact(contact);
    setContact({ name: "", email: "", phone: "", notes: "" });
    await refresh();
  }

  return (
    <section>
      <header className="page-head">
        <div>
          <h2>WhatsApp follow-ups</h2>
          <p>Templates fill in event details. Delivery is tracked as sent or failed.</p>
        </div>
      </header>
      {error && <p className="banner error">{error}</p>}
      {notice && <p className="banner ok">{notice}</p>}
      <div className="detail-grid">
        <article className="panel">
          <h3>Compose</h3>
          <label>
            Event
            <select
              value={eventId}
              onChange={(e) => setEventId(e.target.value ? Number(e.target.value) : "")}
            >
              <option value="">Select event</option>
              {events.map((event) => (
                <option key={event.id} value={event.id}>
                  {event.title}
                </option>
              ))}
            </select>
          </label>
          <label>
            Vendor
            <select
              value={vendorId}
              onChange={(e) => setVendorId(e.target.value ? Number(e.target.value) : "")}
            >
              <option value="">Select vendor</option>
              {vendors.map((vendor) => (
                <option key={vendor.id} value={vendor.id}>
                  {vendor.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Template
            <select value={template} onChange={(e) => setTemplate(e.target.value)}>
              <option value="attendee_reminder">Attendee reminder</option>
              <option value="vendor_followup">Vendor follow-up</option>
              <option value="thank_you">Thank you / feedback</option>
            </select>
          </label>
          <div className="head-actions">
            <button className="btn ghost" onClick={makePreview}>
              Preview
            </button>
            <button className="btn primary" onClick={sendAttendees}>
              Remind attendees
            </button>
            <button className="btn primary" onClick={sendVendor}>
              Message vendor
            </button>
          </div>
          {preview && <pre className="preview">{preview}</pre>}
        </article>
        <article className="panel">
          <h3>Contacts with WhatsApp numbers</h3>
          <form className="form-grid compact" onSubmit={addContact}>
            <label>
              Name
              <input
                value={contact.name}
                onChange={(e) => setContact({ ...contact, name: e.target.value })}
              />
            </label>
            <label>
              Email
              <input
                value={contact.email}
                onChange={(e) => setContact({ ...contact, email: e.target.value })}
              />
            </label>
            <label className="span-2">
              Phone
              <input
                required
                value={contact.phone}
                onChange={(e) => setContact({ ...contact, phone: e.target.value })}
              />
            </label>
            <button className="btn primary" type="submit">
              Add contact
            </button>
          </form>
          {contacts.map((c) => (
            <p key={c.id}>
              {c.name} · {c.email} · {c.phone}
            </p>
          ))}
        </article>
      </div>
      <article className="panel" style={{ marginTop: "1rem" }}>
        <h3>Delivery log</h3>
        {logs.length === 0 && <p className="muted">No messages yet.</p>}
        {logs.map((log) => (
          <div key={log.id} className="log-row">
            <strong>
              {log.to_name || log.to_phone} · {log.status} · {log.provider}
            </strong>
            <p>{log.body}</p>
            {log.error && <p className="muted">{log.error}</p>}
          </div>
        ))}
      </article>
    </section>
  );
}

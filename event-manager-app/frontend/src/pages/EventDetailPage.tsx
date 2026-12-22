import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, formatWhen } from "../api";
import type { EventItem } from "../types";

export default function EventDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [event, setEvent] = useState<EventItem | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    api.event(Number(id)).then(setEvent).catch((err: Error) => setError(err.message));
  }, [id]);

  async function remove() {
    if (!event || !confirm("Delete this event?")) return;
    await api.deleteEvent(event.id);
    navigate("/");
  }

  async function remindAttendees() {
    if (!event) return;
    setError("");
    try {
      await api.sendWhatsapp({
        audience: "attendees",
        event_id: event.id,
        template_key: "attendee_reminder",
      });
      setNotice("WhatsApp reminders queued. Check the WhatsApp page for delivery status.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Send failed");
    }
  }

  if (!event && !error) return <p>Loading...</p>;
  if (!event) return <p className="banner error">{error}</p>;

  return (
    <section>
      <header className="page-head">
        <div>
          <span className={`status ${event.status}`}>{event.status}</span>
          <h2>{event.title}</h2>
          <p>
            {formatWhen(event.start_time)} - {formatWhen(event.end_time)}
          </p>
        </div>
        <div className="head-actions">
          <Link className="btn ghost" to={`/events/${event.id}/edit`}>
            Edit
          </Link>
          <button className="btn danger" onClick={remove}>
            Delete
          </button>
        </div>
      </header>
      {error && <p className="banner error">{error}</p>}
      {notice && <p className="banner ok">{notice}</p>}
      <div className="detail-grid">
        <article className="panel">
          <h3>Details</h3>
          <p>{event.description || "No description"}</p>
          <dl>
            <div>
              <dt>Location</dt>
              <dd>{event.location || "-"}</dd>
            </div>
            <div>
              <dt>Attendees</dt>
              <dd>{event.attendees || "-"}</dd>
            </div>
            <div>
              <dt>Calendar</dt>
              <dd>
                {event.calendar_sync_status}
                {event.calendar_event_id ? ` · ${event.calendar_event_id}` : ""}
              </dd>
            </div>
          </dl>
          <button className="btn primary" onClick={remindAttendees}>
            WhatsApp attendees
          </button>
        </article>
        <article className="panel">
          <h3>Vendors</h3>
          {event.vendors.length === 0 && <p className="muted">No vendors attached.</p>}
          {event.vendors.map((vendor) => (
            <div key={vendor.id} className="vendor-row">
              <div>
                <strong>{vendor.name}</strong>
                <p>
                  {vendor.category} · {vendor.contact_person} · {vendor.phone || "no phone"}
                </p>
              </div>
              <button
                className="btn ghost"
                onClick={async () => {
                  try {
                    await api.sendWhatsapp({
                      audience: "vendor",
                      vendor_id: vendor.id,
                      event_id: event.id,
                      template_key: "vendor_followup",
                    });
                    setNotice(`Follow-up sent to ${vendor.name}.`);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "Send failed");
                  }
                }}
              >
                WhatsApp
              </button>
            </div>
          ))}
        </article>
      </div>
    </section>
  );
}

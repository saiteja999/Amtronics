import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api, formatWhen } from "../api";
import type { EventItem } from "../types";

export default function EventsPage() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<"list" | "week">("list");

  useEffect(() => {
    api
      .events()
      .then(setEvents)
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const grouped = useMemo(() => {
    const map = new Map<string, EventItem[]>();
    for (const event of events) {
      const key = new Date(event.start_time).toLocaleDateString(undefined, {
        weekday: "long",
        month: "short",
        day: "numeric",
      });
      map.set(key, [...(map.get(key) || []), event]);
    }
    return [...map.entries()];
  }, [events]);

  return (
    <section>
      <header className="page-head">
        <div>
          <h2>Events</h2>
          <p>Sorted by start time. Create a draft, confirm it, or cancel from the detail view.</p>
        </div>
        <div className="head-actions">
          <div className="seg">
            <button className={view === "list" ? "active" : ""} onClick={() => setView("list")}>
              List
            </button>
            <button className={view === "week" ? "active" : ""} onClick={() => setView("week")}>
              By day
            </button>
          </div>
          <Link className="btn primary" to="/events/new">
            New event
          </Link>
        </div>
      </header>
      {error && <p className="banner error">{error}</p>}
      {loading && <p className="muted">Loading events...</p>}
      {!loading && events.length === 0 && !error && <p className="empty">No events yet.</p>}

      {view === "list" && (
        <div className="card-list">
          {events.map((event) => (
            <Link key={event.id} to={`/events/${event.id}`} className="event-card">
              <div>
                <span className={`status ${event.status}`}>{event.status}</span>
                <h3>{event.title}</h3>
                <p>
                  {formatWhen(event.start_time)} · {event.location || "No location"}
                </p>
              </div>
              <span className="muted">{event.vendors.length} vendors</span>
            </Link>
          ))}
        </div>
      )}

      {view === "week" && (
        <div className="day-grid">
          {grouped.map(([day, items]) => (
            <article key={day} className="day-col">
              <h3>{day}</h3>
              {items.map((event) => (
                <Link key={event.id} to={`/events/${event.id}`} className="mini-event">
                  <strong>{event.title}</strong>
                  <span>{formatWhen(event.start_time)}</span>
                </Link>
              ))}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

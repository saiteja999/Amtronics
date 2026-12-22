import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, toLocalInput } from "../api";
import type { EventStatus, Vendor } from "../types";

const empty = {
  title: "",
  description: "",
  start_time: "",
  end_time: "",
  location: "",
  attendees: "",
  status: "draft" as EventStatus,
  vendor_ids: [] as number[],
};

export default function EventFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const editing = Boolean(id);
  const [form, setForm] = useState(empty);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.vendors().then(setVendors).catch((err: Error) => setError(err.message));
    if (id) {
      api
        .event(Number(id))
        .then((event) =>
          setForm({
            title: event.title,
            description: event.description,
            start_time: toLocalInput(event.start_time),
            end_time: toLocalInput(event.end_time),
            location: event.location,
            attendees: event.attendees,
            status: event.status,
            vendor_ids: event.vendors.map((v) => v.id),
          })
        )
        .catch((err: Error) => setError(err.message));
    }
  }, [id]);

  function toggleVendor(vendorId: number) {
    setForm((prev) => ({
      ...prev,
      vendor_ids: prev.vendor_ids.includes(vendorId)
        ? prev.vendor_ids.filter((x) => x !== vendorId)
        : [...prev.vendor_ids, vendorId],
    }));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const payload = {
        ...form,
        start_time: form.start_time.length === 16 ? `${form.start_time}:00` : form.start_time,
        end_time: form.end_time.length === 16 ? `${form.end_time}:00` : form.end_time,
        sync_calendar: true,
      };
      const saved = editing
        ? await api.updateEvent(Number(id), payload)
        : await api.createEvent(payload);
      navigate(`/events/${saved.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section>
      <header className="page-head">
        <div>
          <h2>{editing ? "Edit event" : "Create event"}</h2>
          <p>Attendees are comma-separated emails. Calendar invites go out when MCP is connected.</p>
        </div>
        <Link to={editing ? `/events/${id}` : "/"} className="btn ghost">
          Cancel
        </Link>
      </header>
      {error && <p className="banner error">{error}</p>}
      <form className="form-grid" onSubmit={onSubmit}>
        <label>
          Title
          <input
            required
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
          />
        </label>
        <label>
          Status
          <select
            value={form.status}
            onChange={(e) => setForm({ ...form, status: e.target.value as EventStatus })}
          >
            <option value="draft">draft</option>
            <option value="confirmed">confirmed</option>
            <option value="cancelled">cancelled</option>
          </select>
        </label>
        <label>
          Start
          <input
            required
            type="datetime-local"
            value={form.start_time}
            onChange={(e) => setForm({ ...form, start_time: e.target.value })}
          />
        </label>
        <label>
          End
          <input
            required
            type="datetime-local"
            value={form.end_time}
            onChange={(e) => setForm({ ...form, end_time: e.target.value })}
          />
        </label>
        <label className="span-2">
          Location
          <input
            value={form.location}
            onChange={(e) => setForm({ ...form, location: e.target.value })}
          />
        </label>
        <label className="span-2">
          Attendees
          <input
            placeholder="john@example.com, priya@example.com"
            value={form.attendees}
            onChange={(e) => setForm({ ...form, attendees: e.target.value })}
          />
        </label>
        <label className="span-2">
          Description
          <textarea
            rows={4}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
        </label>
        <fieldset className="span-2 vendor-picks">
          <legend>Vendors</legend>
          {vendors.map((vendor) => (
            <label key={vendor.id} className="check">
              <input
                type="checkbox"
                checked={form.vendor_ids.includes(vendor.id)}
                onChange={() => toggleVendor(vendor.id)}
              />
              {vendor.name} · {vendor.category}
            </label>
          ))}
        </fieldset>
        <button className="btn primary" disabled={saving} type="submit">
          {saving ? "Saving..." : "Save event"}
        </button>
      </form>
    </section>
  );
}

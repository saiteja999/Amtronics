import { useEffect, useState, type FormEvent } from "react";
import { api, formatWhen } from "../api";
import type { EventItem, Vendor } from "../types";

const blank = {
  name: "",
  category: "catering",
  contact_person: "",
  email: "",
  phone: "",
  services: "",
  pricing_notes: "",
  rating: 4,
  notes: "",
  website: "",
};

const categories = ["catering", "decoration", "photography", "entertainment", "venue", "other"];

export default function VendorsPage() {
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [form, setForm] = useState(blank);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [selected, setSelected] = useState<Vendor | null>(null);
  const [linked, setLinked] = useState<EventItem[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    setVendors(await api.vendors(q, category));
  }

  useEffect(() => {
    load().catch((err: Error) => setError(err.message));
  }, [q, category]);

  async function openVendor(vendor: Vendor) {
    setSelected(vendor);
    setLinked([]);
    try {
      setLinked(await api.vendorEvents(vendor.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load linked events");
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    try {
      if (editingId) await api.updateVendor(editingId, form);
      else await api.createVendor(form);
      setForm(blank);
      setEditingId(null);
      setNotice("Vendor saved.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    }
  }

  return (
    <section>
      <header className="page-head">
        <div>
          <h2>Vendors</h2>
          <p>Directory for catering, decor, photo, entertainment, and venues.</p>
        </div>
      </header>
      {error && <p className="banner error">{error}</p>}
      {notice && <p className="banner ok">{notice}</p>}
      <div className="toolbar">
        <input placeholder="Search vendors" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>
      <div className="split">
        <div className="card-list">
          {vendors.map((vendor) => (
            <button key={vendor.id} className="event-card as-button" onClick={() => openVendor(vendor)}>
              <div>
                <span className="status draft">{vendor.category}</span>
                <h3>{vendor.name}</h3>
                <p>
                  {vendor.contact_person} · {vendor.rating.toFixed(1)} / 5
                </p>
              </div>
            </button>
          ))}
        </div>
        <div>
          {selected && (
            <article className="panel">
              <h3>{selected.name}</h3>
              <p>{selected.services}</p>
              <p className="muted">{selected.pricing_notes}</p>
              <p>
                {selected.email} · {selected.phone}
              </p>
              <div className="head-actions">
                <button
                  className="btn ghost"
                  onClick={() => {
                    setEditingId(selected.id);
                    setForm({
                      name: selected.name,
                      category: selected.category,
                      contact_person: selected.contact_person,
                      email: selected.email,
                      phone: selected.phone,
                      services: selected.services,
                      pricing_notes: selected.pricing_notes,
                      rating: selected.rating,
                      notes: selected.notes,
                      website: selected.website,
                    });
                  }}
                >
                  Edit
                </button>
                <button
                  className="btn danger"
                  onClick={async () => {
                    await api.deleteVendor(selected.id);
                    setSelected(null);
                    await load();
                  }}
                >
                  Delete
                </button>
              </div>
              <h4>Linked events</h4>
              {linked.length === 0 && <p className="muted">None yet.</p>}
              {linked.map((event) => (
                <p key={event.id}>
                  {event.title} · {formatWhen(event.start_time)}
                </p>
              ))}
            </article>
          )}
          <form className="form-grid compact" onSubmit={onSubmit}>
            <h3 className="span-2">{editingId ? "Edit vendor" : "Add vendor"}</h3>
            <label>
              Name
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </label>
            <label>
              Category
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              Contact
              <input
                value={form.contact_person}
                onChange={(e) => setForm({ ...form, contact_person: e.target.value })}
              />
            </label>
            <label>
              Phone
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </label>
            <label className="span-2">
              Email
              <input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </label>
            <label className="span-2">
              Services
              <textarea
                rows={3}
                value={form.services}
                onChange={(e) => setForm({ ...form, services: e.target.value })}
              />
            </label>
            <label>
              Rating
              <input
                type="number"
                min={1}
                max={5}
                step={0.1}
                value={form.rating}
                onChange={(e) => setForm({ ...form, rating: Number(e.target.value) })}
              />
            </label>
            <label>
              Website
              <input
                value={form.website}
                onChange={(e) => setForm({ ...form, website: e.target.value })}
              />
            </label>
            <label className="span-2">
              Pricing notes
              <input
                value={form.pricing_notes}
                onChange={(e) => setForm({ ...form, pricing_notes: e.target.value })}
              />
            </label>
            <label className="span-2">
              Notes
              <textarea
                rows={2}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </label>
            <button className="btn primary" type="submit">
              Save vendor
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}

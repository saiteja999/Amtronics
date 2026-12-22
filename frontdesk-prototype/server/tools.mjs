/**
 * Simulated MCP tool layer (Node).
 * Swap bodies for real MCP clients later - keep names/args stable.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const RAW = JSON.parse(readFileSync(join(__dirname, "office_state.json"), "utf8"));

function today() {
  return new Date();
}

function isoDate(d) {
  return d.toISOString().slice(0, 10);
}

function addDays(base, offset) {
  const d = new Date(base);
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + offset);
  return d;
}

function loadOfficeState() {
  const state = structuredClone(RAW);
  const now = today();

  for (const event of state.calendar) {
    event.date = isoDate(addDays(now, event.date_offset_days));
    delete event.date_offset_days;
  }

  for (const inv of state.invoices) {
    const due = addDays(now, inv.due_date_offset_days);
    inv.due_date = isoDate(due);
    delete inv.due_date_offset_days;
    const dueMid = new Date(inv.due_date + "T12:00:00");
    const todayMid = new Date(isoDate(now) + "T12:00:00");
    const diff = Math.round((todayMid - dueMid) / 86400000);
    if (diff > 0) {
      inv.status = "overdue";
      inv.days_overdue = diff;
    } else {
      inv.days_until_due = -diff;
    }
  }

  for (const lead of state.leads) {
    lead.last_touch_date = isoDate(addDays(now, -lead.last_touch_days_ago));
  }

  for (const mail of state.inbox) {
    const received = new Date(now.getTime() - mail.received_hours_ago * 3600000);
    mail.received_at = received.toISOString().slice(0, 16);
  }

  return state;
}

function ok(payload) {
  return JSON.stringify(payload, null, 2);
}

export function calendar_list_today() {
  const state = loadOfficeState();
  const date = isoDate(today());
  const events = state.calendar.filter((e) => e.date === date);
  return ok({
    source: "mcp://calendar (simulated)",
    date,
    count: events.length,
    events,
    needs_prep: events.filter((e) => e.needs_prep),
  });
}

export function calendar_list_upcoming({ days = 3 } = {}) {
  const state = loadOfficeState();
  const n = Math.max(1, Math.min(Number(days) || 3, 14));
  const start = isoDate(today());
  const end = isoDate(addDays(today(), n - 1));
  const events = state.calendar.filter((e) => e.date >= start && e.date <= end);
  return ok({ source: "mcp://calendar (simulated)", from: start, to: end, events });
}

export function crm_list_stale_leads({ min_days_since_touch = 5, stages = "warm,hot" } = {}) {
  const state = loadOfficeState();
  const allowed = new Set(
    String(stages)
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
  const minDays = Math.max(1, Number(min_days_since_touch) || 5);
  const leads = state.leads
    .filter((l) => allowed.has(l.stage.toLowerCase()) && l.last_touch_days_ago >= minDays)
    .sort((a, b) => b.last_touch_days_ago - a.last_touch_days_ago);
  return ok({
    source: "mcp://crm (simulated → HubSpot/Salesforce)",
    filter: { min_days_since_touch: minDays, stages: [...allowed].sort() },
    count: leads.length,
    leads,
  });
}

export function crm_list_leads({ stage = "all" } = {}) {
  const state = loadOfficeState();
  const s = String(stage).toLowerCase().trim();
  const leads = s === "all" ? state.leads : state.leads.filter((l) => l.stage.toLowerCase() === s);
  return ok({ source: "mcp://crm (simulated)", stage: s, leads });
}

export function invoices_list_overdue() {
  const state = loadOfficeState();
  const invoices = state.invoices
    .filter((i) => i.status === "overdue")
    .sort((a, b) => (b.days_overdue || 0) - (a.days_overdue || 0));
  return ok({
    source: "mcp://invoices (simulated → QuickBooks)",
    count: invoices.length,
    total_overdue_usd: invoices.reduce((sum, i) => sum + i.amount_usd, 0),
    invoices,
  });
}

export function invoices_draft_reminder({ invoice_id = "" } = {}) {
  const state = loadOfficeState();
  const overdue = state.invoices.filter((i) => i.status === "overdue");
  if (!overdue.length) return ok({ error: "No overdue invoices found." });

  let target = overdue[0];
  if (invoice_id) {
    target = overdue.find((i) => i.id === invoice_id);
    if (!target) return ok({ error: `Invoice ${invoice_id} not found or not overdue.` });
  } else {
    target = [...overdue].sort((a, b) => (b.days_overdue || 0) - (a.days_overdue || 0))[0];
  }

  const body = `Hi ${target.client} team,

Friendly reminder that invoice ${target.id} for $${target.amount_usd.toFixed(2)} was due on ${target.due_date} (${target.days_overdue || 0} days ago).

Please let us know if you need a copy of the invoice or want to arrange payment. Happy to help either way.

Thanks,
Northline Studio Billing`;

  return ok({
    source: "mcp://invoices (simulated → QuickBooks)",
    action: "draft_reminder",
    invoice: target,
    to: target.contact_email,
    subject: `Friendly reminder - invoice ${target.id}`,
    body,
    note: "Draft only - not sent. Real QuickBooks/Gmail MCP can send after approval.",
  });
}

export function payroll_status() {
  const state = loadOfficeState();
  const people = state.payroll;
  const blockers = people.filter((p) => p.status !== "ready");
  return ok({
    source: "mcp://payroll (simulated → Gusto)",
    pay_period: "current",
    ready_count: people.filter((p) => p.status === "ready").length,
    blocker_count: blockers.length,
    blockers,
    all: people,
  });
}

export function hr_create_onboarding_checklist({ employee_name, start_day = "Monday" } = {}) {
  const state = loadOfficeState();
  const name = (employee_name || "New Hire").trim();
  const checklist = state.onboarding_template.map((task, i) => ({
    step: i + 1,
    task,
    owner: "HR/Ops",
    done: false,
  }));
  return ok({
    source: "mcp://hr (simulated → Gusto/Notion)",
    employee: name,
    starts: start_day,
    checklist,
    suggested_kickoff: `Schedule manager kickoff for ${name} on ${start_day} morning.`,
  });
}

export function inbox_list_unread() {
  const state = loadOfficeState();
  const messages = state.inbox.filter((m) => m.unread);
  return ok({
    source: "mcp://inbox (simulated → Google Workspace)",
    count: messages.length,
    messages,
  });
}

export function office_morning_status() {
  return ok({
    source: "mcp://office-briefing (simulated aggregator)",
    generated_for: isoDate(today()),
    calendar_today: JSON.parse(calendar_list_today()),
    stale_warm_leads: JSON.parse(crm_list_stale_leads({ min_days_since_touch: 5, stages: "warm,hot" })),
    overdue_invoices: JSON.parse(invoices_list_overdue()),
    payroll: JSON.parse(payroll_status()),
    unread_inbox: JSON.parse(inbox_list_unread()),
  });
}

export const TOOLS = [
  {
    type: "function",
    function: {
      name: "calendar_list_today",
      description: "List today's meetings and which ones need prep.",
      parameters: { type: "object", properties: {}, additionalProperties: false },
    },
  },
  {
    type: "function",
    function: {
      name: "calendar_list_upcoming",
      description: "List upcoming meetings for the next N days.",
      parameters: {
        type: "object",
        properties: {
          days: { type: "integer", description: "Days ahead including today (1-14).", default: 3 },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "crm_list_stale_leads",
      description: "List warm/hot leads that have not been followed up recently.",
      parameters: {
        type: "object",
        properties: {
          min_days_since_touch: { type: "integer", default: 5 },
          stages: { type: "string", default: "warm,hot" },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "crm_list_leads",
      description: "List CRM leads, optionally by stage.",
      parameters: {
        type: "object",
        properties: { stage: { type: "string", default: "all" } },
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "invoices_list_overdue",
      description: "List overdue invoices and total AR overdue.",
      parameters: { type: "object", properties: {}, additionalProperties: false },
    },
  },
  {
    type: "function",
    function: {
      name: "invoices_draft_reminder",
      description: "Draft a polite reminder for an overdue invoice.",
      parameters: {
        type: "object",
        properties: { invoice_id: { type: "string", default: "" } },
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "payroll_status",
      description: "Show payroll readiness and blockers for the current period.",
      parameters: { type: "object", properties: {}, additionalProperties: false },
    },
  },
  {
    type: "function",
    function: {
      name: "hr_create_onboarding_checklist",
      description: "Create an onboarding checklist for a new hire.",
      parameters: {
        type: "object",
        properties: {
          employee_name: { type: "string" },
          start_day: { type: "string", default: "Monday" },
        },
        required: ["employee_name"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "inbox_list_unread",
      description: "List unread email that may need action.",
      parameters: { type: "object", properties: {}, additionalProperties: false },
    },
  },
  {
    type: "function",
    function: {
      name: "office_morning_status",
      description:
        "One morning briefing across calendar, stale leads, overdue invoices, payroll blockers, and unread inbox.",
      parameters: { type: "object", properties: {}, additionalProperties: false },
    },
  },
];

const TOOL_MAP = {
  calendar_list_today,
  calendar_list_upcoming,
  crm_list_stale_leads,
  crm_list_leads,
  invoices_list_overdue,
  invoices_draft_reminder,
  payroll_status,
  hr_create_onboarding_checklist,
  inbox_list_unread,
  office_morning_status,
};

export function runTool(name, args = {}) {
  const fn = TOOL_MAP[name];
  if (!fn) return ok({ error: `Unknown tool: ${name}` });
  try {
    return fn(args);
  } catch (err) {
    return ok({ error: `${name} failed: ${err.message}` });
  }
}

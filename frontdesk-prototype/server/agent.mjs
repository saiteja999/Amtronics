import { TOOLS, runTool } from "./tools.mjs";

const GROQ_MODEL = "openai/gpt-oss-20b";
const MAX_TOOL_ROUNDS = 6;

const SYSTEM_PROMPT = `You are Frontdesk, an AI office OS assistant for a small company.
You help with calendar, CRM/leads, invoices, payroll/HR, and inbox triage.

Rules:
- Use the available tools to fetch live office data before answering factual questions.
- Prefer tools over guessing. You may call multiple tools when needed.
- Be concise, practical, and action-oriented (what needs attention + next steps).
- When drafting emails or checklists, return the draft clearly for human approval.
- Never claim you sent an email or changed payroll unless a tool result says so.
- If a tool returns an error, explain it briefly and suggest what to try next.
- Frame answers as an office briefing when the user asks for morning status / overview.`;

function parseArgs(raw) {
  if (!raw) return {};
  if (typeof raw === "object") return raw;
  try {
    const data = JSON.parse(raw);
    return data && typeof data === "object" ? data : {};
  } catch {
    return {};
  }
}

export async function runAgent(userMessage, history = []) {
  const apiKey = (process.env.GROQ_API_KEY || "").trim();
  if (!apiKey) {
    throw new Error("Missing GROQ_API_KEY. Set it in .env (local) or Netlify env vars (deploy).");
  }

  const messages = [{ role: "system", content: SYSTEM_PROMPT }];
  for (const turn of history) {
    if ((turn.role === "user" || turn.role === "assistant") && turn.content) {
      messages.push({ role: turn.role, content: turn.content });
    }
  }
  messages.push({ role: "user", content: userMessage });

  const traces = [];

  for (let round = 0; round < MAX_TOOL_ROUNDS; round += 1) {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: GROQ_MODEL,
        messages,
        tools: TOOLS,
        tool_choice: "auto",
        temperature: 0.2,
        max_tokens: 1200,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Groq API error ${res.status}: ${errText}`);
    }

    const data = await res.json();
    const choice = data.choices?.[0]?.message;
    if (!choice) throw new Error("Empty response from Groq.");

    const toolCalls = choice.tool_calls || [];
    const assistantMsg = {
      role: "assistant",
      content: choice.content || "",
    };
    if (toolCalls.length) {
      assistantMsg.tool_calls = toolCalls.map((tc) => ({
        id: tc.id,
        type: "function",
        function: {
          name: tc.function.name,
          arguments: tc.function.arguments || "{}",
        },
      }));
    }
    messages.push(assistantMsg);

    if (!toolCalls.length) {
      return {
        answer: (choice.content || "").trim() || "Done.",
        tool_calls: traces,
      };
    }

    for (const tc of toolCalls) {
      const name = tc.function.name;
      const args = parseArgs(tc.function.arguments);
      const result = runTool(name, args);
      traces.push({ name, arguments: args, result });
      messages.push({
        role: "tool",
        tool_call_id: tc.id,
        content: result,
      });
    }
  }

  return {
    answer:
      "I hit the tool-call limit while gathering office data. Try a more specific question.",
    tool_calls: traces,
  };
}

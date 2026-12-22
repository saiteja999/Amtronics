import { PDFParse } from "pdf-parse";
import { embedTexts } from "./embed.mjs";
import {
  createDocument,
  deleteDocument,
  getSupabase,
  insertChunks,
  matchChunks,
} from "./db.mjs";

const CHUNK_SIZE = 700;
const CHUNK_OVERLAP = 120;
const TOP_K = 5;
const GROQ_MODEL = "openai/gpt-oss-20b";

const SYSTEM_PROMPT =
  "You are a helpful document assistant. Answer the user's question using ONLY " +
  "the provided context from the uploaded document. If the answer is not in the " +
  "context, say you cannot find that information in the document. Be concise and clear. " +
  "Do not invent facts.";

export function chunkText(text, chunkSize = CHUNK_SIZE, overlap = CHUNK_OVERLAP) {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return [];
  if (cleaned.length <= chunkSize) return [cleaned];

  const chunks = [];
  let start = 0;
  while (start < cleaned.length) {
    const end = start + chunkSize;
    const chunk = cleaned.slice(start, end).trim();
    if (chunk) chunks.push(chunk);
    if (end >= cleaned.length) break;
    start = Math.max(0, end - overlap);
  }
  return chunks;
}

export async function extractText(filename, buffer) {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".txt")) {
    return buffer.toString("utf8").trim();
  }
  if (lower.endsWith(".pdf")) {
    const parser = new PDFParse({ data: buffer });
    try {
      const result = await parser.getText();
      return (result?.text || "").trim();
    } finally {
      await parser.destroy().catch(() => {});
    }
  }
  throw new Error("Unsupported file type. Please upload a PDF or TXT file.");
}

export async function ingestDocument({ filename, base64, previousDocumentId = null }) {
  const buffer = Buffer.from(base64, "base64");
  const text = await extractText(filename, buffer);
  if (!text) throw new Error("No extractable text found in that file.");

  const chunks = chunkText(text);
  if (!chunks.length) throw new Error("Document produced no chunks.");

  const client = getSupabase();

  if (previousDocumentId) {
    try {
      await deleteDocument(client, previousDocumentId);
    } catch {
      // best-effort cleanup
    }
  }

  const embeddings = await embedTexts(chunks);
  const documentId = await createDocument(client, filename);
  const rows = chunks.map((content, i) => ({
    content,
    chunk_index: i,
    embedding: embeddings[i],
  }));
  await insertChunks(client, documentId, rows);

  return {
    document_id: documentId,
    filename,
    chunk_count: chunks.length,
    char_count: text.length,
  };
}

function buildContextBlock(matches) {
  if (!matches.length) return "";
  return matches
    .map((m, i) => {
      const sim = m.similarity != null ? ` | similarity=${Number(m.similarity).toFixed(3)}` : "";
      return `[${i + 1}${sim}]\n${(m.content || "").trim()}`;
    })
    .join("\n\n");
}

export async function answerQuestion({ question, documentId }) {
  const apiKey = (process.env.GROQ_API_KEY || "").trim();
  if (!apiKey) throw new Error("Missing GROQ_API_KEY.");

  const queryEmbedding = (await embedTexts([question]))[0];
  const client = getSupabase();
  const matches = await matchChunks(client, queryEmbedding, TOP_K, documentId);
  const context = buildContextBlock(matches);

  if (!context) {
    return {
      answer: "I could not find relevant content in the uploaded document for that question.",
      sources: [],
    };
  }

  const userPrompt =
    `Context from the uploaded document:\n\n${context}\n\n` +
    `Question: ${question}\n\n` +
    "Answer using only the context above.";

  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: GROQ_MODEL,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.2,
      max_tokens: 800,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Groq API error ${res.status}: ${errText}`);
  }

  const data = await res.json();
  const answer = (data.choices?.[0]?.message?.content || "").trim();
  return { answer, sources: matches };
}

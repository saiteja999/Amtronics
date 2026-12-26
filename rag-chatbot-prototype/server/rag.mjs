/**
 * Core RAG pipeline.
 *
 * Ingest: extract text -> chunk -> embed -> store in Supabase
 * Ask:    embed question -> retrieve nearest chunks -> Groq answers from those chunks only
 *
 * Keys stay on the server. The React UI never sees GROQ_API_KEY or SUPABASE_KEY.
 */

import { PDFParse } from "pdf-parse";
import { embedTexts } from "./embed.mjs";
import {
  createDocument,
  deleteDocument,
  getSupabase,
  insertChunks,
  matchChunks,
} from "./db.mjs";

// ~700 characters keeps each chunk focused. 120 characters of overlap protects
// sentences that sit on a chunk boundary. TOP_K is how many chunks we retrieve.
const CHUNK_SIZE = 700;
const CHUNK_OVERLAP = 120;
const TOP_K = 5;
const GROQ_MODEL = "openai/gpt-oss-20b";

// This system prompt is the anti-hallucination rule: the model may use only
// the retrieved document text, and it must refuse if the answer is missing.
const SYSTEM_PROMPT =
  "You are a helpful document assistant. Answer the user's question using ONLY " +
  "the provided context from the uploaded document. If the answer is not in the " +
  "context, say you cannot find that information in the document. Be concise and clear. " +
  "Do not invent facts.";

/**
 * Split cleaned text into overlapping windows.
 * Example: a 1500-character doc becomes several ~700-character chunks.
 */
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
    // Step back by `overlap` so neighboring chunks share their boundary text.
    start = Math.max(0, end - overlap);
  }
  return chunks;
}

/**
 * Turn an uploaded PDF or TXT into plain text.
 * Image-only scanned PDFs will fail here because this demo has no OCR.
 */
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

/**
 * Full ingest path for one file.
 * previousDocumentId is deleted first so this demo stays on one knowledge source.
 */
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
      // Best-effort cleanup. A failed delete should not block the new upload.
    }
  }

  // Each chunk gets a 384-number embedding. Similar meaning -> similar vector.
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

/**
 * Pack retrieved chunks into a labeled block the model can read.
 * Similarity scores are included so the UI and the model can see match strength.
 */
function buildContextBlock(matches) {
  if (!matches.length) return "";
  return matches
    .map((m, i) => {
      const sim = m.similarity != null ? ` | similarity=${Number(m.similarity).toFixed(3)}` : "";
      return `[${i + 1}${sim}]\n${(m.content || "").trim()}`;
    })
    .join("\n\n");
}

/**
 * Full ask path for one question.
 * 1. Embed the question with the same model used at ingest
 * 2. Retrieve the closest chunks for this document_id
 * 3. Ask Groq to answer using only that context
 */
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
      // Low temperature keeps the reply closer to the retrieved text.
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
  // sources are returned so the UI can show Retrieved context under the answer.
  return { answer, sources: matches };
}

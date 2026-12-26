/**
 * Netlify function for POST /api/ingest (via the redirect in netlify.toml).
 * Same job as the local Vite middleware: parse the upload and run ingestDocument.
 */

import { ingestDocument } from "../../server/rag.mjs";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export async function handler(event) {
  // Browsers send OPTIONS first for some cross-origin posts.
  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers: cors, body: "" };
  }
  if (event.httpMethod !== "POST") {
    return {
      statusCode: 405,
      headers: { ...cors, "Content-Type": "application/json" },
      body: JSON.stringify({ error: "Method not allowed" }),
    };
  }

  try {
    const body = JSON.parse(event.body || "{}");
    const filename = (body.filename || "").trim();
    const base64 = body.base64 || "";
    const previousDocumentId = body.previous_document_id || null;

    if (!filename || !base64) {
      return {
        statusCode: 400,
        headers: { ...cors, "Content-Type": "application/json" },
        body: JSON.stringify({ error: "filename and base64 are required" }),
      };
    }

    const result = await ingestDocument({ filename, base64, previousDocumentId });
    return {
      statusCode: 200,
      headers: { ...cors, "Content-Type": "application/json" },
      body: JSON.stringify(result),
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers: { ...cors, "Content-Type": "application/json" },
      body: JSON.stringify({ error: err.message || "Ingest failed" }),
    };
  }
}

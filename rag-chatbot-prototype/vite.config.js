import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { answerQuestion, ingestDocument } from "./server/rag.mjs";

async function readJson(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

function apiPlugin() {
  return {
    name: "rag-api",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith("/api/")) return next();

        if (req.method === "OPTIONS") {
          res.statusCode = 204;
          res.end();
          return;
        }

        const send = (code, payload) => {
          res.statusCode = code;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify(payload));
        };

        try {
          if (req.url === "/api/ingest" && req.method === "POST") {
            const body = await readJson(req);
            const result = await ingestDocument({
              filename: (body.filename || "").trim(),
              base64: body.base64 || "",
              previousDocumentId: body.previous_document_id || null,
            });
            return send(200, result);
          }

          if (req.url === "/api/chat" && req.method === "POST") {
            const body = await readJson(req);
            const result = await answerQuestion({
              question: (body.question || body.message || "").trim(),
              documentId: body.document_id || body.documentId,
            });
            return send(200, result);
          }

          return send(404, { error: "Not found" });
        } catch (err) {
          return send(500, { error: err.message || "Server error" });
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  for (const key of ["GROQ_API_KEY", "SUPABASE_URL", "SUPABASE_KEY"]) {
    if (env[key]) process.env[key] = env[key];
  }

  return {
    plugins: [react(), apiPlugin()],
    server: { port: 5174 },
  };
});

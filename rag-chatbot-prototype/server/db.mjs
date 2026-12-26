/**
 * Supabase helpers for this RAG demo.
 *
 * documents: one row per uploaded file
 * chunks:    text + 384-dim embedding, linked to a document
 * match_chunks: Postgres RPC that finds the nearest chunk vectors
 */

import { createClient } from "@supabase/supabase-js";

/** Create a server-side Supabase client from env vars. Keys never go to the browser. */
export function getSupabase() {
  const url = (process.env.SUPABASE_URL || "").trim();
  const key = (process.env.SUPABASE_KEY || "").trim();
  if (!url || !key) {
    throw new Error("Missing SUPABASE_URL or SUPABASE_KEY in environment.");
  }
  return createClient(url, key);
}

/** Insert a documents row and return its uuid. Chunks are stored separately. */
export async function createDocument(client, filename) {
  const { data, error } = await client
    .from("documents")
    .insert({ filename })
    .select("id")
    .single();
  if (error || !data) throw new Error(error?.message || "Failed to create document.");
  return data.id;
}

/** Delete a document. The schema cascades, so its chunks are removed too. */
export async function deleteDocument(client, documentId) {
  const { error } = await client.from("documents").delete().eq("id", documentId);
  if (error) throw new Error(error.message);
}

/**
 * Insert chunk rows in batches of 50 so a large file does not send one huge payload.
 * Each row needs content, chunk_index, and the embedding vector.
 */
export async function insertChunks(client, documentId, rows) {
  if (!rows.length) return;
  const payload = rows.map((row) => ({
    document_id: documentId,
    content: row.content,
    chunk_index: row.chunk_index,
    embedding: row.embedding,
  }));

  const batchSize = 50;
  for (let i = 0; i < payload.length; i += batchSize) {
    const batch = payload.slice(i, i + batchSize);
    const { error } = await client.from("chunks").insert(batch);
    if (error) throw new Error(error.message);
  }
}

/**
 * Semantic search: find the chunks whose embeddings are closest to the question.
 * filter_document_id keeps results inside the currently uploaded file.
 */
export async function matchChunks(client, queryEmbedding, matchCount = 5, documentId = null) {
  const params = {
    query_embedding: queryEmbedding,
    match_count: matchCount,
  };
  if (documentId) params.filter_document_id = documentId;

  const { data, error } = await client.rpc("match_chunks", params);
  if (error) throw new Error(error.message);
  return data || [];
}

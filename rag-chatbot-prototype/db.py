"""
Legacy Streamlit database helpers.

The current app uses server/db.mjs. This file talks to the same Supabase tables:
documents, chunks, and the match_chunks RPC.
"""

from __future__ import annotations

import os
from typing import Any

from supabase import Client, create_client


def get_supabase_client() -> Client:
    """Build a client from SUPABASE_URL and SUPABASE_KEY."""
    url = os.getenv("SUPABASE_URL", "").strip()
    key = os.getenv("SUPABASE_KEY", "").strip()
    if not url or not key:
        raise ValueError(
            "Missing SUPABASE_URL or SUPABASE_KEY. Copy .env.example to .env and fill in your keys."
        )
    return create_client(url, key)


def create_document(client: Client, filename: str) -> str:
    """Insert a documents row and return its uuid."""
    result = (
        client.table("documents")
        .insert({"filename": filename})
        .execute()
    )
    if not result.data:
        raise RuntimeError("Failed to create document row in Supabase.")
    return result.data[0]["id"]


def delete_document(client: Client, document_id: str) -> None:
    """Deletes a document and cascades to its chunks."""
    client.table("documents").delete().eq("id", document_id).execute()


def insert_chunks(
    client: Client,
    document_id: str,
    rows: list[dict[str, Any]],
) -> None:
    """Insert chunk rows. Each row: content, chunk_index, embedding (list[float])."""
    if not rows:
        return
    payload = [
        {
            "document_id": document_id,
            "content": row["content"],
            "chunk_index": row["chunk_index"],
            "embedding": row["embedding"],
        }
        for row in rows
    ]
    # Batch inserts to stay under free-tier request size limits
    batch_size = 50
    for i in range(0, len(payload), batch_size):
        batch = payload[i : i + batch_size]
        result = client.table("chunks").insert(batch).execute()
        if result.data is None and getattr(result, "error", None):
            raise RuntimeError(f"Failed to insert chunks: {result.error}")


def match_chunks(
    client: Client,
    query_embedding: list[float],
    match_count: int = 5,
    document_id: str | None = None,
) -> list[dict[str, Any]]:
    """Call the match_chunks RPC to find nearest chunk embeddings."""
    params: dict[str, Any] = {
        "query_embedding": query_embedding,
        "match_count": match_count,
    }
    if document_id:
        params["filter_document_id"] = document_id

    result = client.rpc("match_chunks", params).execute()
    return result.data or []

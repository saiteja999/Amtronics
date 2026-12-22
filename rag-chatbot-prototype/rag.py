"""Chunking, local embeddings, storage, retrieval, and Groq answer generation."""

from __future__ import annotations

import io
import os
import re
from functools import lru_cache
from typing import Any

from groq import Groq
from pypdf import PdfReader
from sentence_transformers import SentenceTransformer

import db

EMBED_MODEL_NAME = "sentence-transformers/all-MiniLM-L6-v2"
CHUNK_SIZE = 700
CHUNK_OVERLAP = 120
TOP_K = 5
# llama-3.3-70b-versatile was shut down for free/developer tiers (Aug 2026)
GROQ_MODEL = "openai/gpt-oss-20b"

SYSTEM_PROMPT = (
    "You are a helpful document assistant. Answer the user's question using ONLY "
    "the provided context from the uploaded document. If the answer is not in the "
    "context, say you cannot find that information in the document. Be concise and clear. "
    "Do not invent facts."
)


@lru_cache(maxsize=1)
def get_embedder() -> SentenceTransformer:
    return SentenceTransformer(EMBED_MODEL_NAME)


def extract_text_from_upload(filename: str, file_bytes: bytes) -> str:
    lower = filename.lower()
    if lower.endswith(".pdf"):
        reader = PdfReader(io.BytesIO(file_bytes))
        parts: list[str] = []
        for page in reader.pages:
            text = page.extract_text() or ""
            parts.append(text)
        return "\n".join(parts).strip()
    if lower.endswith(".txt"):
        return file_bytes.decode("utf-8", errors="ignore").strip()
    raise ValueError("Unsupported file type. Please upload a PDF or TXT file.")


def chunk_text(text: str, chunk_size: int = CHUNK_SIZE, overlap: int = CHUNK_OVERLAP) -> list[str]:
    cleaned = re.sub(r"\s+", " ", text).strip()
    if not cleaned:
        return []
    if len(cleaned) <= chunk_size:
        return [cleaned]

    chunks: list[str] = []
    start = 0
    while start < len(cleaned):
        end = start + chunk_size
        chunk = cleaned[start:end].strip()
        if chunk:
            chunks.append(chunk)
        if end >= len(cleaned):
            break
        start = max(0, end - overlap)
    return chunks


def embed_texts(texts: list[str]) -> list[list[float]]:
    model = get_embedder()
    vectors = model.encode(texts, normalize_embeddings=True, show_progress_bar=False)
    return [v.tolist() for v in vectors]


def ingest_document(filename: str, file_bytes: bytes, previous_document_id: str | None = None) -> dict[str, Any]:
    """Parse, chunk, embed, and store a document. Replaces previous doc if provided."""
    text = extract_text_from_upload(filename, file_bytes)
    if not text:
        raise ValueError("No extractable text found in that file.")

    chunks = chunk_text(text)
    if not chunks:
        raise ValueError("Document produced no chunks.")

    client = db.get_supabase_client()

    if previous_document_id:
        try:
            db.delete_document(client, previous_document_id)
        except Exception:
            # Best-effort cleanup; continue with new ingest
            pass

    embeddings = embed_texts(chunks)
    document_id = db.create_document(client, filename)
    rows = [
        {
            "content": chunk,
            "chunk_index": i,
            "embedding": embeddings[i],
        }
        for i, chunk in enumerate(chunks)
    ]
    db.insert_chunks(client, document_id, rows)

    return {
        "document_id": document_id,
        "filename": filename,
        "chunk_count": len(chunks),
        "char_count": len(text),
    }


def retrieve_context(question: str, document_id: str, top_k: int = TOP_K) -> list[dict[str, Any]]:
    query_embedding = embed_texts([question])[0]
    client = db.get_supabase_client()
    return db.match_chunks(
        client,
        query_embedding=query_embedding,
        match_count=top_k,
        document_id=document_id,
    )


def build_context_block(matches: list[dict[str, Any]]) -> str:
    if not matches:
        return ""
    parts = []
    for i, m in enumerate(matches, start=1):
        content = (m.get("content") or "").strip()
        similarity = m.get("similarity")
        header = f"[{i}]"
        if similarity is not None:
            header = f"[{i} | similarity={float(similarity):.3f}]"
        parts.append(f"{header}\n{content}")
    return "\n\n".join(parts)


def answer_question(question: str, document_id: str) -> dict[str, Any]:
    api_key = os.getenv("GROQ_API_KEY", "").strip()
    if not api_key:
        raise ValueError("Missing GROQ_API_KEY. Copy .env.example to .env and add your Groq key.")

    matches = retrieve_context(question, document_id)
    context = build_context_block(matches)
    if not context:
        return {
            "answer": "I could not find relevant content in the uploaded document for that question.",
            "sources": [],
        }

    client = Groq(api_key=api_key)
    user_prompt = (
        f"Context from the uploaded document:\n\n{context}\n\n"
        f"Question: {question}\n\n"
        "Answer using only the context above."
    )

    completion = client.chat.completions.create(
        model=GROQ_MODEL,
        messages=[
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": user_prompt},
        ],
        temperature=0.2,
        max_tokens=800,
    )
    answer = (completion.choices[0].message.content or "").strip()
    return {"answer": answer, "sources": matches}

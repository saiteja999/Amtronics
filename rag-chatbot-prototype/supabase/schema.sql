-- RAG Chatbot POC schema for Supabase + pgvector
-- Run this once in the Supabase SQL Editor (Dashboard → SQL → New query)

-- Enable pgvector
create extension if not exists vector;

-- Uploaded documents (one active doc per demo session is fine)
create table if not exists documents (
  id uuid primary key default gen_random_uuid(),
  filename text not null,
  uploaded_at timestamptz not null default now()
);

-- Text chunks with embeddings (all-MiniLM-L6-v2 = 384 dims)
create table if not exists chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references documents (id) on delete cascade,
  content text not null,
  chunk_index int not null,
  embedding vector(384) not null,
  created_at timestamptz not null default now()
);

create index if not exists chunks_document_id_idx on chunks (document_id);

-- Cosine similarity index (HNSW works well on small free-tier demo volumes)
create index if not exists chunks_embedding_idx
  on chunks
  using hnsw (embedding vector_cosine_ops);

-- Similarity search RPC used by the app
create or replace function match_chunks (
  query_embedding vector(384),
  match_count int default 5,
  filter_document_id uuid default null
)
returns table (
  id uuid,
  document_id uuid,
  content text,
  chunk_index int,
  similarity float
)
language sql
stable
as $$
  select
    c.id,
    c.document_id,
    c.content,
    c.chunk_index,
    1 - (c.embedding <=> query_embedding) as similarity
  from chunks c
  where filter_document_id is null or c.document_id = filter_document_id
  order by c.embedding <=> query_embedding
  limit greatest(match_count, 1);
$$;

-- Demo-friendly access: allow anon key to read/write (POC only - tighten for production)
alter table documents enable row level security;
alter table chunks enable row level security;

drop policy if exists "Allow all on documents" on documents;
create policy "Allow all on documents"
  on documents
  for all
  using (true)
  with check (true);

drop policy if exists "Allow all on chunks" on chunks;
create policy "Allow all on chunks"
  on chunks
  for all
  using (true)
  with check (true);

-- Table privileges for anon key (POC only - tighten for production)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table documents to anon, authenticated;
grant select, insert, update, delete on table chunks to anon, authenticated;

-- Allow RPC execution for anon / authenticated roles
grant execute on function match_chunks(vector(384), int, uuid) to anon, authenticated;

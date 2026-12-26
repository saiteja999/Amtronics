# Chapter 8. Vector databases

RAG applications are possible because of **embeddings**. Chapter 4 explained that an embedding is a **vector**: a list of numbers that places a chunk of text as a point.

Once every chunk is a vector, the app needs a place to store those vectors and search them later. That store is a **vector database**.

When you ask a question, the app turns the question into a vector too, then looks for stored chunk vectors that sit close to it.

## Why a normal text search is not enough

A traditional database is very good at exact matches:

```text
Find rows where state = 'Texas'
Find rows where filename = 'CompanyA-Benefits-2026.pdf'
```

RAG also needs meaning search:

```text
Find chunks whose meaning is close to:
"Does my plan cover dental cleaning?"
```

That second search compares vectors. So the database must be able to store vectors, not only names and dates.

## Two common ways to store vectors

**1. A traditional database with vector support**

Postgres is a widely used traditional database. With the **pgvector** add-on, Postgres can store embeddings in a vector column and search by closeness.

This prototype uses **Supabase**, which is hosted Postgres, plus pgvector.

**2. A dedicated vector database**

Some products are built mainly for vector storage and vector search. They still keep the chunk text, and they usually keep extra labels beside each vector.

Both options do the same job for RAG:

```text
chunk text + embedding vector + labels
        |
        v
   vector database
        |
        v
question vector -> nearest chunk vectors
```

## Store metadata with the vectors

A vector alone is not enough. Each stored chunk should also keep **metadata**: labels that describe the chunk.

Useful metadata includes:

- document name
- page or section
- company
- state
- year
- department

Metadata makes filtering easier. The app can shortlist the right rows first, then run vector search only on that shortlist.

## Example: filter by state

Suppose a company stores insurance chunks for several states.

| chunk text | state | document |
| --- | --- | --- |
| Dental cleaning is covered twice per year. Deductible is $500. | Texas | `Texas-Benefits-2026.pdf` |
| Dental cleaning is covered once per year. Deductible is $750. | Ohio | `Ohio-Benefits-2026.pdf` |
| Dental cleaning is not covered. Deductible is $1,000. | California | `California-Benefits-2026.pdf` |

**Question:** `What is my dental deductible in Texas?`

Without metadata, vector search might still see the Ohio or California dental chunks, because the wording is similar.

With metadata, the app can first keep only rows where `state = Texas`, then search vectors inside that shortlist.

```text
all stored chunks
        |
        v
filter metadata: state = Texas
        |
        v
shortlist: only Texas chunks
        |
        v
vector search on that shortlist
        |
        v
Texas dental chunk, deductible $500
```

The Texas employee should not get Ohio's $750 deductible just because the sentences look alike. Metadata keeps retrieval inside the right slice of documents.

## What this prototype stores

After **Process document**, this demo stores:

- the filename
- each chunk's text
- each chunk's embedding vector
- which document the chunk belongs to

That document id is a simple metadata filter. Questions search only the current uploaded file, not some older file.

A fuller company app would add more metadata, such as state, year, or department, and filter on those labels before vector search.

## What to remember

Embeddings made RAG search possible, because meaning can be stored as vectors. A vector database keeps those vectors. pgvector lets Postgres do that job. Dedicated vector databases do it too. Metadata, such as state, lets the app shortlist first so the nearest vectors also come from the right documents.

Next: [How to use this prototype](09-this-prototype.md)

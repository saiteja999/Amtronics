# Chapter 4. What are embeddings?

An **embedding** is a **vector**: a list of numbers that places a piece of text as a point.

People often talk about **64-dimension**, **128-dimension**, or **256-dimension** embeddings. That number is how many values are in the list. This prototype uses **384** dimensions, which is the same idea with a longer list.

The app makes one embedding for every document chunk, and later one embedding for your question. Similar text gets points that sit close together. Different text gets points that sit farther apart.

## A point in 2D or 3D

On a 2D map, a point needs **2 numbers**:

```text
Point A: (2, 3)
```

In 3D space, a point needs **3 numbers**:

```text
Point B: (2, 3, 5)
```

The first number is one axis, the second number is the next axis, and so on. Together they say where the point sits.

## 64, 128, or 256 dimensions

A 256-dimension embedding is the same idea, with **256 numbers** instead of 2 or 3:

```text
[0.12, -0.04, 0.33, ... 256 numbers in total]
```

You cannot draw 256 axes on paper. You can still treat the embedding as a point. Each dimension is one coordinate of that point. You do not read the numbers one by one like labeled spreadsheet columns. The whole list together represents the meaning of the text.

| Embedding size | What it means |
| --- | --- |
| 64 dimensions | a point described by 64 numbers |
| 128 dimensions | a point described by 128 numbers |
| 256 dimensions | a point described by 256 numbers |
| 384 dimensions | what this demo stores for each chunk |

A larger dimension count gives the model more room to describe meaning. For using this app, the important part is simpler: every chunk becomes one of these points.

## How you choose 64, 128, or 256 dimensions

You usually do **not** pick the dimension by hand. The embedding model you choose decides it.

A company may use different AI providers, for example:

- OpenAI
- Claude
- Amazon

Each provider offers models. Some models are for chat. Some models are for embeddings. The embedding model card or docs will say something like "this model returns 256-dimension vectors" or "1536-dimension vectors."

That choice depends on:

- which provider and model the company prefers
- the accuracy they need for search
- cost and speed
- what the database is set up to store

Once the model is chosen, the flow is:

```text
choose embedding model
        |
        v
model says the dimension, such as 64, 128, 256, or 384
        |
        v
every chunk is turned into a vector of that length
        |
        v
those vectors are stored in the database
```

This prototype uses one embedding model, and that model returns **384** numbers. The database is set up for 384-dimension vectors. Questions must use the same model, so the question point and the chunk points live in the same space.

If a company later switches from one embedding model to another, the dimension may change. Old stored vectors cannot be mixed with the new ones. The documents need to be embedded again and stored again.

## Every chunk gets an embedding

When you process a document, the app splits it into chunks and makes an embedding for each chunk.

```text
chunk 1 text  ->  embedding point 1
chunk 2 text  ->  embedding point 2
chunk 3 text  ->  embedding point 3
```

Your question also becomes a point. Retrieval then looks for chunk points that are close to the question point.

## Two examples: similar vs different

**Example 1. Similar meaning, short distance**

Question:

```text
How do I reset my account password?
```

Chunk:

```text
If you forgot your password, open the login page and choose Forgot password.
```

These two texts mean similar things, so their embeddings should be close.

**Example 2. Different meaning, longer distance**

Question:

```text
How do I reset my account password?
```

Chunk:

```text
The cafeteria is open from 8:00am to 6:00pm on weekdays.
```

These two texts mean different things, so their embeddings should be farther apart.

## Euclidean distance: the simple way to measure closeness

The simplest distance between two points is **Euclidean distance**: the straight-line gap between them.

In 2D, if the question is at `(2, 3)` and a chunk is at `(4, 6)`:

```text
distance = sqrt( (4-2)^2 + (6-3)^2 )
         = sqrt( 4 + 9 )
         = sqrt(13)
         ≈ 3.6
```

A teaching picture:

| Text | Teaching point | Distance from the question |
| --- | --- | --- |
| Question: reset password | `(2, 3)` | 0 |
| Chunk: forgot password steps | `(2.2, 3.1)` | about `0.2`, short |
| Chunk: cafeteria hours | `(8, 1)` | about `6.3`, longer |

Short distance means the points are near each other, so the texts are more similar. Longer distance means the texts are less related.

The same distance idea works with 64, 128, 256, or 384 numbers. There are just more coordinates in the subtraction. You still compare two points and ask how far apart they are.

This demo also reports a **similarity** score in **Retrieved context**. A higher score means closer meaning, which matches a shorter distance. Always glance at the chunk text. Close is not a guarantee that the chunk answers the whole question.

## Why this helps search

Keyword search looks for the same words. Embedding search can still match when the wording changes, because similar meaning lands near the same place.

When you ask a question, the app:

1. Makes an embedding for the question
2. Finds the stored chunk embeddings with the shortest distance
3. Sends those chunk texts to the chat model

## Two different jobs

| Job | What it does | What you see |
| --- | --- | --- |
| Search helper | Turns each chunk and the question into an embedding | Nothing directly. It only helps find chunks |
| Chat model | Writes the reply | The assistant message in the chat |

The search helper does not write the answer. The chat model does not search the file by itself. RAG uses both: first find, then write.

## What you may notice in this demo

- The first time you process a document, setup can take a minute or two
- Later questions are faster
- Search by meaning can still miss exact IDs, ticket numbers, or rare names

For using the app, remember this: embeddings are vectors. Each chunk becomes a point. Similar chunks sit a short distance from the question, so those chunks are the ones retrieved.

Next: [How RAG works, step by step](05-how-rag-works.md)

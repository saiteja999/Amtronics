# Chapter 10. Limits of this demo and production next steps

This prototype shows the document Q&A loop clearly. It is not a finished company knowledge base.

## Current limits

- One document at a time
- PDF and TXT only
- Scanned picture-only PDFs will not work
- Source passages are shown, but not page numbers
- No login or per-person document access
- Best with small demo files

## What a production version usually adds

- Many documents in one knowledge base
- Citations with page numbers
- Login and access control
- Refresh when a policy file changes
- Better search for names, IDs, and ticket numbers
- Analytics on questions the documents cannot answer
- A widget that can sit inside an internal portal

## A simple way to test any document bot

Write 20 real questions:

- 10 the documents can answer
- 5 the documents cannot answer
- 5 that are easy to confuse with general internet knowledge

A good system answers the first group from the file, refuses the second group, and does not replace company policy with generic public advice.

## Closing idea

ChatGPT is useful because it has public knowledge. A company assistant is useful when it answers from the company's own documents. RAG is the pattern that finds those documents first, then writes an answer from them.

Back to the [handbook index](README.md)

# Chapter 6. Chunking and retrieval

**Chunking** means cutting a document into smaller passages. **Retrieval** means picking the passages that best match your question.

The model never needs the whole file at once. It needs the few passages that can answer you.

## Why cut the file at all?

If the app treated the whole help-desk note as one blob, password reset, cafeteria hours, parking, and holidays would be mixed together. A parking question could pull in a lot of unrelated text.

Smaller passages keep each search result focused.

```text
whole file
[ password + cafeteria + parking + holidays mixed ]

passages
[ password ] [ account lock ] [ parking ] [ holidays ]
```

## Overlap, with a big paragraph

Take this longer paragraph from a company insurance note:

```text
Company A employee health plan. Preventive care is covered at 100 percent
when you use an in-network clinic. Your annual deductible is $500 for
in-network care and $1,000 for out-of-network care. After the deductible,
the plan pays 80 percent of covered services. Dental cleaning is covered
twice per year if you stay in network. Submit claims within 90 days of the
visit. If a claim is denied, you may appeal within 30 days by writing to
HR with the denial letter and receipts. Keep copies of every receipt.
```

The app does not keep that whole paragraph as one search piece. It cuts it into chunks. The **bold** sentences are the overlap: they appear at the end of chunk 1 and again at the start of chunk 2.

**Chunk 1**

Company A employee health plan. Preventive care is covered at 100 percent when you use an in-network clinic. Your annual deductible is $500 for in-network care and $1,000 for out-of-network care. After the deductible, the plan pays 80 percent of covered services. **Dental cleaning is covered twice per year if you stay in network. Submit claims within 90 days of the visit.**

**Chunk 2**

**Dental cleaning is covered twice per year if you stay in network. Submit claims within 90 days of the visit.** If a claim is denied, you may appeal within 30 days by writing to HR with the denial letter and receipts. Keep copies of every receipt.

The overlapping part is:

**Dental cleaning is covered twice per year if you stay in network. Submit claims within 90 days of the visit.**

```text
Chunk 1:  [ start of paragraph ................ | OVERLAP ]
Chunk 2:                         [ OVERLAP | rest of paragraph ...... ]
```

## Why overlap is important

Suppose you ask: `How many dental cleanings are covered, and how long do I have to submit a claim?`

That answer sits on the cut between the two chunks. With overlap, both chunks still contain the dental and 90-day sentences, so retrieval can find a complete passage.

Without overlap, chunk 1 might stop after the deductible, and chunk 2 might start at the appeal. The dental and claim-deadline sentences could be split or lost from the matching chunk. The model would then see only half the rule.

Overlap copies the boundary text into both chunks so a question near the cut can still retrieve a full, usable passage.

## What retrieval does with your question

The stored passages stay the same. Each new question can pick different passages.

**Question:** `How do I reset my account password?`  
Useful passages: reset steps, reset email, maybe account lock.

**Question:** `Where do employees park?`  
Useful passage: parking, Lot B.

**Question:** `What is the office Wi-Fi password?`  
No passage contains Wi-Fi. Retrieval may still return the nearest passages, because the app always returns the closest matches. Nearest is not the same as correct. The answer step should then say the information is not in the document.

## How to check retrieval in the app

After an answer appears, open **Retrieved context**. You should see the passages the app used, and a similarity score.

- High score and matching topic: retrieval likely did its job
- High score but wrong topic: check whether the answer drifted
- Answer not supported by those passages: do not trust the answer

If retrieval picks the wrong passages, the LLM cannot repair that from company policy. The app told it to use only the retrieved text.

## When answers go wrong

- The needed sentence was split, and the matching passage was not among the ones returned
- A passage mixed two topics, such as password reset next to cafeteria hours
- The PDF text came out messy, so search had poor passages to choose from
- You asked for a full summary of a long handbook. A few passages cannot cover everything

For everyday use: upload a clear PDF or TXT, ask a specific question, and check Retrieved context before relying on the answer.

Next: [Grounding, citations, and hallucination](07-grounding-and-hallucination.md)

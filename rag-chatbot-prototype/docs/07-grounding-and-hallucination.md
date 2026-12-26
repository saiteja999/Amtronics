# Chapter 7. Grounding, citations, and hallucination

**Hallucination** means the model states something that is not in the source. It can invent a policy, a date, or a password and still sound sure of itself.

**Grounding** means the answer is tied to passages from your document.

## How this app tries to stay grounded

1. Search only the uploaded document
2. Put the matching passages into the prompt
3. Tell the model to use only that text
4. Tell the model to say when the answer is missing
5. Show the retrieved passages so you can check

The app's standing instruction is:

> Answer using only the provided context. If the answer is not in the context, say you cannot find that information. Do not invent facts.

## Why company documents should be the only source

If the assistant mixes public ChatGPT knowledge with company files, you cannot tell which sentence came from policy and which sentence came from the internet. For HR, legal, support, and operations, that mix is risky.

The insurance example from Chapter 2 is the same rule. If you work at Company A, a dental deductible answer should come from Company A's insurance document, not from ChatGPT's general knowledge and not from Company B's plan.

RAG makes the allowed source clear: the retrieved passages.

## Citations

A **citation** tells you where each part of the answer came from. This demo shows the source passages under **Retrieved context**. A fuller product also puts numbered references in the answer itself.

### Example: Company A insurance answer with citations

**Question**

```text
Does my health insurance cover dental cleaning, what is my deductible,
and how long do I have to submit a claim?
```

**Answer with numbered citations**

```text
Company A's 2026 plan covers two preventive dental cleanings per year
if you stay in network. [1]
The in-network deductible is $500. [2]
Submit claims within 90 days of the visit. [3]
```

Each number points to a source:

**[1]** Document: `CompanyA-Benefits-2026.pdf`  
Section: Dental  
Page: 4  
Snippet: "Preventive dental cleaning is covered twice per year for in-network providers."

**[2]** Document: `CompanyA-Benefits-2026.pdf`  
Section: Deductibles  
Page: 2  
Snippet: "The in-network annual deductible is $500."

**[3]** Document: `CompanyA-Benefits-2026.pdf`  
Section: Claims  
Page: 7  
Snippet: "Submit claims within 90 days of the visit."

```text
Answer sentence                     came from
--------------------------------    ------------------------------------------
two dental cleanings per year  [1]  CompanyA-Benefits-2026.pdf, page 4, Dental
$500 in-network deductible     [2]  CompanyA-Benefits-2026.pdf, page 2, Deductibles
claims within 90 days          [3]  CompanyA-Benefits-2026.pdf, page 7, Claims
```

If the same answer had used Company B's PDF, or no document at all, the citations would show that. That is how you check whether the assistant used the right company file.

Citations help you trust the answer, and they help you catch a bad search. If citation [2] pointed to a cafeteria note instead of the deductible section, you would know retrieval went wrong.

## What you should still check

- The model can misread a retrieved paragraph
- Retrieval can return the wrong passage
- The document itself can be outdated
- Some questions need a human decision, not just a quote from the file

Grounding reduces made-up answers. It does not replace reading the source when the topic matters.

Next: [Vector databases](08-vector-databases.md)

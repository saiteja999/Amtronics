# Chapter 2. ChatGPT knowledge vs company documents

When you ask ChatGPT a general question, it answers from **public knowledge**: books, websites, and other public text it learned from. That is useful for "explain photosynthesis" or "write a polite follow-up email."

A company has a different need. The useful answers live in **internal documents**:

- Policy manuals
- Product specs
- Support notes
- Contracts and procedures
- Meeting notes
- Employee insurance plans

Those files are usually private, change often, and were never part of ChatGPT's public knowledge.

## Example: your company insurance policy

Suppose you work at **Company A** and ask:

```text
Does my health insurance cover dental cleaning, and what is my deductible?
```

**If you ask ChatGPT**, you usually get general information:

```text
Many health plans cover preventive dental cleanings. Deductibles vary by plan.
Check your benefits booklet or ask HR for your exact coverage.
```

That answer is reasonable as public advice. It is not Company A's policy. It does not tell you Company A's deductible, waiting period, or whether dental is included this year.

**If Company A builds a RAG chatbot on Company A's insurance document**, the app searches that file first, then answers from those passages:

```text
Company A's 2026 employee plan covers two preventive dental cleanings per year.
The in-network deductible is $500. See section 4 of the Company A benefits PDF.
```

The second answer is useful because it came from **Company A's** document.

## Use the right company's document

If you work at Company A, the assistant should read **Company A's** insurance document.

It should not answer from:

- Company B's insurance PDF
- A generic public article about health insurance
- Last year's Company A plan, if the current plan replaced it

```text
Question: What is my dental deductible?

ChatGPT / general knowledge
  -> typical industry answer, not your plan

Company B insurance document
  -> Company B's numbers, wrong employer

Company A insurance document
  -> Company A's numbers, the document you should use
```

A RAG app is only as correct as the documents it is allowed to search. The right company file matters as much as the question.

## Why pasting the whole company wiki is a bad idea

You could try to paste every internal file into the chat. That fails quickly:

- A chat has a token limit, such as 100k or 150k tokens, so a whole wiki may not fit
- Long pastes cost more and run slower
- The model may miss the one paragraph that actually answers the question
- Private text would be sent even when it is not needed

## The better rule

For a company assistant, the model's input should come from the approved document, not from public internet knowledge.

That is how you use this prototype:

1. Upload a PDF or TXT, such as Company A's insurance policy
2. Let the app prepare that document
3. Ask questions about that document
4. If the answer is not in the document, the app should say so

This does not make the model perfect. It does stop the assistant from treating public trivia, or another company's file, as if it were your company policy.

Next: [What is RAG?](03-what-is-rag.md)

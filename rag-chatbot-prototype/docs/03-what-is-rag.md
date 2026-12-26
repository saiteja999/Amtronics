# Chapter 3. What is RAG?

**RAG** means **Retrieval-Augmented Generation**.

The three letters are the three jobs:

| Letter | Word | Job |
| --- | --- | --- |
| R | Retrieval | Find the most relevant passages from your document |
| A | Augmented | Add those passages to the question as context |
| G | Generation | Ask the LLM to write an answer from that context |

In plain language: search the file first, then let the model write.

## Worked example: 7 passages, pick 3, then answer

Imagine a short help-desk note split into **7 passages**. Each passage is 2 or 3 sentences.

**Your question:** `How do I reset my account password?`

| Passage | Text |
| --- | --- |
| 1 | If you forgot your password, open the login page and choose Forgot password. Enter the work email on the account. The system sends a reset link to that inbox. |
| 2 | After five failed sign-in attempts, the account is locked for 15 minutes. A lock is not the same as a forgotten password. Wait for the lock to expire, or ask IT to unlock the account. |
| 3 | The cafeteria is open from 8:00am to 6:00pm on weekdays. Hot lunch is served until 2:00pm. Weekend hours are posted on the kitchen door. |
| 4 | The password reset email usually arrives within two minutes. If it does not arrive, check the spam folder. The reset link expires after 30 minutes. |
| 5 | Employee parking is in Lot B behind the building. Visitor parking is in Lot A near the front entrance. Overnight parking needs a manager note. |
| 6 | After a password reset, sign in with the new password. If two-factor authentication is enabled, approve the prompt on your phone. Old reset links stop working once a new password is saved. |
| 7 | The office is closed on public holidays listed in the HR calendar. Holiday pay rules are in the employee handbook. Facilities posts any extra closure dates by email. |

### R: Retrieval, pick the useful passages

The app compares your question with each passage and keeps the closest matches. In this teaching example, it keeps 3.

| Passage | Why it is useful here |
| --- | --- |
| 1 | Password reset steps |
| 4 | Reset email and link expiry |
| 2 | Account lock after failed sign-in |

Passages about the cafeteria, parking, and holidays are left out. Passage 6 is related, but it missed this top 3. If you later ask about two-factor after a reset, retrieval can pick passage 6 then.

### A: Augmented, add those passages to the question

The app does not send the whole note to the model. It adds only the retrieved passages.

```text
System: Answer only from the provided document passages.
If the answer is not there, say you cannot find it.

User:
Here are the passages from the uploaded document:

1. If you forgot your password, open the login page and choose Forgot password.
   Enter the work email on the account. The system sends a reset link to that inbox.

2. The password reset email usually arrives within two minutes. If it does not
   arrive, check the spam folder. The reset link expires after 30 minutes.

3. After five failed sign-in attempts, the account is locked for 15 minutes.
   A lock is not the same as a forgotten password.

Question: How do I reset my account password?
```

That packed question is the **augmented** input.

### G: Generation, write the answer

The LLM writes the reply from those passages. A grounded answer:

```text
Open the login page, choose Forgot password, and enter your work email.
Use the reset link from that inbox. The email usually arrives within two
minutes, and the link expires after 30 minutes. If the account is locked
after failed sign-in attempts, that is a separate lock, not the reset flow.
```

The model did not need the parking or cafeteria passages.

## Ingestion: prepare the documents once

R, A, and G happen when someone asks a question. Before that, the app has to prepare the documents. That setup process is called **ingestion**.

Ingestion is the base for using a RAG application. You do it once for every document. After that, RAG can look up those stored passages whenever a question is asked.

The ingestion steps are:

1. **Take the documents.** For example, Company A's insurance PDF, or the help-desk note above.
2. **Pre-process the text.** Read the PDF or TXT and clean the text so it can be searched. Remove empty pages, fix broken line breaks, and keep the useful wording.
3. **Break the text into chunks.** Cut the document into smaller passages, like the 7 passages in the example.
4. **Generate embeddings for each chunk.** Turn every chunk into a meaning vector, as Chapter 4 explains.
5. **Store them in the database.** Save the chunk text and its embedding so later questions can find them.

```text
documents
    |
    v
pre-process text
    |
    v
break into chunks
    |
    v
embed each chunk
    |
    v
store in the database
    |
    v
ready for questions
```

In this prototype, **Process document** is ingestion. After it finishes, you can ask many questions without uploading the file again. Each question uses retrieval, augmentation, and generation against the stored chunks.

If the document changes, ingest it again. Old chunks should not answer questions about a replaced policy.

## Why RAG exists

A plain LLM answers from what it already knows. RAG answers from **your** file.

Without retrieval, the model might invent a refund policy. With retrieval, the app first finds the matching paragraphs, then tells the model: use only these.

## Two moments in the app

**Ingestion, once per document:** take the file, pre-process the text, chunk it, embed each chunk, and store the results.

**Ask, every question:** retrieve the closest chunks, augment the prompt, and generate the answer. The chat can also show the source passages.

Next: [What are embeddings?](04-what-are-embeddings.md)

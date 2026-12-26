# Chapter 1. What is an LLM?

An **LLM** is a large language model. In everyday use, you can think of it as a **next-token generator**.

You give it some text. It looks at that text and writes the next small piece. Then it looks at the longer text and writes the next piece again. A full answer is that loop, repeated many times.

You do not need to know how the model is built inside. For using this app, the useful idea is: the model continues text, one small piece at a time.

## What is a token?

A **token** is a small piece of text the model reads or writes. Sometimes a token is a whole word. Sometimes a word is broken into more than one token.

Common cases:

| Text | Possible tokens | What happened |
| --- | --- | --- |
| `reset` | `reset` | One short word stayed one token |
| `password` | `password` | Another whole word |
| `Forgot` | `Forgot` | Capital letters can stay with the word |
| `unbelievable` | `un` + `believ` + `able` | A longer word was split into pieces |
| `2026` | `202` + `6` | A number can be split |
| `helpdesk-notes.txt` | `help` + `desk` + `-` + `notes` + `.` + `txt` | A filename can become several tokens |

The exact split depends on the model. The point is simple: the model does not always work in whole words. It works in tokens.

## A next-token example

Start with this text:

```text
Please reset my
```

The model now chooses the next token. A likely choice is `account`, so the text becomes:

```text
Please reset my account
```

Then it chooses again. A likely next token is `password`:

```text
Please reset my account password
```

Then it continues until the reply is finished. That is why an LLM can write a paragraph: it keeps adding the next token.

A teaching picture of the choices:

| Next token candidate | How likely it feels |
| --- | --- |
| account | high |
| settings | medium |
| banana | very low |

The scores above are only an illustration. You do not need the real numbers to use the app.

## Counting tokens in a few sentences

Take these three sentences:

```text
If you forgot your password, open the login page and choose Forgot password.
Enter the work email on the account.
The system sends a reset link to that inbox.
```

A teaching split looks like this:

```text
If | you | forgot | your | password | , | open | the | login | page | and |
choose | Forgot | password | . | Enter | the | work | email | on | the |
account | . | The | system | sends | a | reset | link | to | that | inbox | .
```

That short passage is about **35 tokens**. Some pieces are whole words, such as `password`. Some are punctuation, such as `,` and `.`. A longer word can also break into more than one token, which is why token count is not the same as word count.

In a similar way, when a model says it can handle **100k tokens**, it means about **100,000** of those same small pieces. The limit is counted in tokens, not in words, pages, or vocabulary size. Tokens often feel like words, but they are a bit different.

Those tokens are used for both:

- **Input:** the question, earlier chat, and any document text
- **Output:** the answer, written one next token at a time

When that budget is used up, people say the chat **ran out of tokens**. LLM limits are set on this token budget.

## What this means when you use the chatbot

When you type a question, the app does not look up a saved answer like a search box. The model writes a reply from the text it was given.

That is useful for:

- Explaining a passage
- Summarizing a document
- Answering a question in plain language

It is not a database. If the needed fact was never given to the model, it may still write a confident sentence. Later chapters show how this app tries to prevent that by giving the model only the uploaded document.

## Prompts and chat messages

A **prompt** is the full input sent to the model.

In this app, that input has three familiar parts.

**System message:** standing instructions from the app, such as "act as a document assistant" and "answer only from the uploaded file."

```text
System: You are a helpful document assistant. Answer only from the provided document.
If the answer is not in the document, say you cannot find it.
```

**User message:** what you asked, plus the document passages the app found.

```text
User: How do I reset my account password?
```

**Assistant message:** the reply you see in the chat window.

```text
Assistant: Open the login page, choose Forgot password, and enter your work email.
```

```text
You type a question
        |
        v
App adds instructions + document passages
        |
        v
LLM writes the next tokens
        |
        v
You see the assistant reply
```

A simple token count for one turn:

```text
User: How do I reset my account password?
```

That question is about **8 tokens**.

```text
Assistant: Open the login page, choose Forgot password, and enter your work email.
```

That answer is about **16 tokens**.

After this turn, the chat has used about **8 + 16 = 24 tokens** for the question and answer.

If you then ask a follow-up, the next prompt usually includes the earlier turn as context:

```text
User: How do I reset my account password?          about 8 tokens
Assistant: Open the login page, choose Forgot
password, and enter your work email.               about 16 tokens
User: How long does the reset link last?           about 8 tokens
```

The new question is not sent alone. The model also reads the previous question and answer, so the running total grows: about **8 + 16 + 8 = 32 tokens**, plus any instructions or document passages the app adds. That is why a long chat uses more of the token budget.

## Temperature, in plain language

**Temperature** is a setting for how freely the model picks the next token.

- **Low temperature:** safer, more repeatable answers. Better for document Q&A.
- **Medium temperature:** same general meaning, wording may change.
- **High temperature:** more varied wording, more chance of drifting.

This prototype uses a low temperature so answers stay close to the uploaded document.

## Where the model runs in this app

The chat model runs on the server, through Groq. The website never holds the API key. You upload a file, ask a question, and read the answer. The next chapters explain why that answer should come from your file, not from general internet knowledge.

Next: [ChatGPT knowledge vs company documents](02-chatgpt-and-private-knowledge.md)

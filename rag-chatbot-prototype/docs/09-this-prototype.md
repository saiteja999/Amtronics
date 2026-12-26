# Chapter 9. How to use this prototype

This app is a document Q&A chatbot. You upload one PDF or TXT, then ask questions about that file.

## Start it

```bash
cd rag-chatbot-prototype
npm install
npm run dev
```

Open [http://localhost:5174](http://localhost:5174).

## Use it

1. Click **Choose File** and pick a PDF or TXT
2. Click **Process document**
3. Wait until the sidebar shows the filename and passage count
4. Type a question and click **Send**
5. Open **Retrieved context** to see the passages behind the answer

The first Process document can take a minute or two while search setup finishes. Later questions are faster.

## Buttons

- **Clear chat** empties the conversation on screen
- **Clear doc** unloads the current file from the page
- Processing a new file replaces the previous document

## Try the sample file

Upload [`examples/helpdesk-notes.txt`](examples/helpdesk-notes.txt). Then ask:

- `How do I reset my account password?`
- `Where do employees park?`
- `What is the office Wi-Fi password?`

The first two should be answerable from the file. The Wi-Fi question should get a "cannot find it" style reply.

You can also upload a handbook chapter saved as `.txt` and ask what RAG stands for.

## What stays private in this demo

API keys stay on the server. The browser only sends the file and your questions.

Next: [Limits of this demo and production next steps](10-limits-and-next-steps.md)

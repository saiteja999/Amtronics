# Chapter 5. How RAG works, step by step

This chapter follows one file through the app. You can upload the same file yourself: [`examples/helpdesk-notes.txt`](examples/helpdesk-notes.txt).

## The file you start with

```text
Company Help Desk Notes

Password reset
If you forgot your password, open the login page and choose Forgot password.
Enter the work email on the account. The system sends a reset link to that inbox.

Account lock
After five failed sign-in attempts, the account is locked for 15 minutes.
A lock is not the same as a forgotten password. Wait for the lock to expire,
or ask IT to unlock the account.

Cafeteria
The cafeteria is open from 8:00am to 6:00pm on weekdays. Hot lunch is served
until 2:00pm. Weekend hours are posted on the kitchen door.

Reset email
The password reset email usually arrives within two minutes. If it does not
arrive, check the spam folder. The reset link expires after 30 minutes.

Parking
Employee parking is in Lot B behind the building. Visitor parking is in Lot A
near the front entrance. Overnight parking needs a manager note.

After reset
After a password reset, sign in with the new password. If two-factor
authentication is enabled, approve the prompt on your phone. Old reset links
stop working once a new password is saved.

Holidays
The office is closed on public holidays listed in the HR calendar. Holiday pay
rules are in the employee handbook. Facilities posts any extra closure dates
by email.
```

## What you do

```text
1. Choose the file
2. Click Process document
3. Wait until the app says the document is ready
4. Ask a question
5. Read the answer and open Retrieved context
```

## What the app does behind the screen

You do not need to run these steps yourself. They explain what "Process document" and "Send" are doing.

**Process document** is **ingestion**: take the file, pre-process the text, break it into chunks, embed each chunk, and store them. You do this once per document. Later questions reuse that stored setup.

**Upload.** The browser sends the file to the app server.

**Read the text.** A TXT file is already text. A PDF is converted to text. A scanned PDF that is only pictures will not work in this demo.

**Split the file.** A long file is cut into smaller passages so search can find a local section instead of the whole document.

**Prepare search.** Each passage gets a meaning fingerprint, then the passages are stored.

**Ask.** Your question also gets a fingerprint.

**Retrieve.** The app finds the passages closest to the question.

**Answer.** The LLM writes a reply from those passages only.

## Try these two questions

After the help-desk file is ready, ask:

```text
How do I reset my account password?
```

A good answer uses the reset steps from the file, such as Forgot password, the work email, and the reset link.

Then ask:

```text
What is the office Wi-Fi password?
```

The file does not contain a Wi-Fi password. A good reply is that the information is not in the document. The app should not invent one.

## What changes for you

| Step | What you see |
| --- | --- |
| Before upload | Empty chat, "Process a document first" |
| After Process document | Filename and how many passages were prepared |
| After a question | Assistant answer, plus Retrieved context |
| After a missing-fact question | A "cannot find it" style reply |

Next: [Chunking and retrieval](06-chunking-and-retrieval.md)

"""
Legacy Streamlit UI for the RAG demo.

The current UI is React in src/App.jsx. This file still shows the same flow:
upload a PDF/TXT, ingest it, then ask questions grounded in that document.
"""

from __future__ import annotations

import os

import streamlit as st
from dotenv import load_dotenv

import rag

load_dotenv()

st.set_page_config(
    page_title="Document Q&A Demo",
    page_icon="📄",
    layout="centered",
)

# Session state keeps the active document and chat between Streamlit reruns.
if "messages" not in st.session_state:
    st.session_state.messages = []
if "document_id" not in st.session_state:
    st.session_state.document_id = None
if "document_name" not in st.session_state:
    st.session_state.document_name = None
if "chunk_count" not in st.session_state:
    st.session_state.chunk_count = 0


def env_ready() -> tuple[bool, list[str]]:
    """Return whether Groq and Supabase keys are present."""
    missing = []
    if not os.getenv("GROQ_API_KEY", "").strip():
        missing.append("GROQ_API_KEY")
    if not os.getenv("SUPABASE_URL", "").strip():
        missing.append("SUPABASE_URL")
    if not os.getenv("SUPABASE_KEY", "").strip():
        missing.append("SUPABASE_KEY")
    return (len(missing) == 0, missing)


def clear_chat() -> None:
    st.session_state.messages = []


def clear_document() -> None:
    st.session_state.document_id = None
    st.session_state.document_name = None
    st.session_state.chunk_count = 0
    clear_chat()


# ---- sidebar: upload and document controls ----
with st.sidebar:
    st.title("Document Q&A")
    st.caption("Upload a PDF or TXT, then ask questions about it.")

    ready, missing = env_ready()
    if not ready:
        st.error("Missing env vars: " + ", ".join(missing))
        st.info("Copy `.env.example` → `.env` and add your keys. See README.")
    else:
        st.success("API keys loaded")

    uploaded = st.file_uploader(
        "Upload document",
        type=["pdf", "txt"],
        help="One document at a time for this demo.",
        disabled=not ready,
    )

    if uploaded is not None and ready:
        if st.button("Process document", type="primary", use_container_width=True):
            # Ingest: extract, chunk, embed, store
            with st.spinner("Chunking + embedding (first run may download the model)..."):
                try:
                    result = rag.ingest_document(
                        filename=uploaded.name,
                        file_bytes=uploaded.getvalue(),
                        previous_document_id=st.session_state.document_id,
                    )
                    st.session_state.document_id = result["document_id"]
                    st.session_state.document_name = result["filename"]
                    st.session_state.chunk_count = result["chunk_count"]
                    clear_chat()
                    st.success(
                        f"Ready: {result['filename']} ({result['chunk_count']} chunks)"
                    )
                except Exception as exc:
                    st.error(f"Ingest failed: {exc}")

    if st.session_state.document_id:
        st.markdown("---")
        st.markdown(f"**Active doc:** `{st.session_state.document_name}`")
        st.caption(f"{st.session_state.chunk_count} chunks indexed")
        col_a, col_b = st.columns(2)
        with col_a:
            if st.button("Clear chat", use_container_width=True):
                clear_chat()
                st.rerun()
        with col_b:
            if st.button("Clear doc", use_container_width=True):
                clear_document()
                st.rerun()

    st.markdown("---")
    with st.expander("Know more - this is just a demo", expanded=False):
        st.markdown(
            """
Explore what a production **Document Q&A / Knowledge Base Chatbot** can include
beyond this prototype:

- **Multi-document** knowledge bases
- **Source citations** (page numbers / snippets)
- **Custom branding** and system prompts
- **User login + multi-tenant** hosting for many clients
- **Embeddable widget** (one script tag on any site)
- **Analytics** (most-asked questions, gaps in docs)

This demo maps cleanly to paid work: support docs, product manuals, HR policies,
research papers, and internal knowledge bases.

**Contact for a custom build:** [your-email@example.com](mailto:your-email@example.com)
            """.strip()
        )


# ---- main chat: retrieve + generate ----
st.header("Ask your document")
st.write(
    "Upload a PDF or TXT in the sidebar, process it, then chat. "
    "Answers are grounded only in the uploaded content."
)

if not st.session_state.document_id:
    st.info("No document loaded yet. Upload and process a file to start chatting.")
else:
    for message in st.session_state.messages:
        with st.chat_message(message["role"]):
            st.markdown(message["content"])

    prompt = st.chat_input("Ask a question about the document...")
    if prompt:
        st.session_state.messages.append({"role": "user", "content": prompt})
        with st.chat_message("user"):
            st.markdown(prompt)

        with st.chat_message("assistant"):
            with st.spinner("Searching document + generating answer..."):
                try:
                    result = rag.answer_question(
                        question=prompt,
                        document_id=st.session_state.document_id,
                    )
                    answer = result["answer"]
                    st.markdown(answer)
                    sources = result.get("sources") or []
                    if sources:
                        with st.expander("Retrieved context"):
                            for i, src in enumerate(sources, start=1):
                                sim = src.get("similarity")
                                label = f"Chunk {i}"
                                if sim is not None:
                                    label += f" (similarity {float(sim):.3f})"
                                st.markdown(f"**{label}**")
                                st.write(src.get("content", ""))
                except Exception as exc:
                    answer = f"Sorry - something went wrong: `{exc}`"
                    st.error(answer)

        st.session_state.messages.append({"role": "assistant", "content": answer})

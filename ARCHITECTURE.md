# Architecture: Local Document Explorer

This document outlines the architectural design, assumptions, and implementation details for the Local Document Explorer chatbot.

---

## Core Architecture

The solution follows a three-tier architecture that leverages the **Model Context Protocol (MCP)** for seamless integration between the LLM and local capabilities.

```
┌─────────────────────────┐        stdio / MCP        ┌──────────────────────────┐
│   Next.js Frontend      │ ◄───────────────────────► │  Python FastMCP Backend  │
│   (chat UI + API)       │                           │  (RAG tools + ChromaDB)  │
└────────────┬────────────┘                           └──────────────────────────┘
             │  HTTP
             ▼
        Ollama (llama3.2)
```

| Layer | Technology | Role |
|---|---|---|
| Frontend | Next.js / React / Tailwind CSS | User interactions, file uploads, chat display |
| API Layer | Next.js Route Handlers | MCP client, orchestrates tool-call loop with Ollama |
| Backend | Python FastMCP Server | Document processing, ChromaDB vector store, HR mock |

---

## Design Decisions

### Model Context Protocol (MCP)
Using MCP decouples the LLM logic from the specific tool implementation. This allows horizontal scaling of capabilities (adding more tools) without bloating the core chat logic. The API layer acts as the MCP client; the Python server acts as the MCP server.

### Local-First Design
Using Ollama and ChromaDB ensures that user data and documents stay entirely within the local environment, prioritising privacy and eliminating cloud LLM costs and latency.

### FastMCP Framework
Selected for the Python backend to enable rapid development of tools using a clean decorator-based syntax (`@mcp.tool()`).

### Retrieval-Augmented Generation (RAG)
Documents are chunked and stored in ChromaDB so the chatbot can handle files that would otherwise exceed the LLM's context window. The top-3 most relevant chunks are retrieved per query.

---

## Assumptions

- **Local Ollama instance:** Ollama is running on `localhost:11434` with the `llama3.2` model pulled.
- **File system access:** The API layer has permissions to spawn the Python virtual environment and run the MCP server script via `stdio`.
- **Single user:** No multi-tenancy; the vector store is shared for the current session and reset on each `make frontend`.

---

## Technical Implementation

### Handling Different Document Formats

The `load_document` tool in `server.py` handles multi-format ingestion:

| Format | Library | Notes |
|---|---|---|
| PDF | `pypdf` | Extracts text across all pages |
| TXT | Built-in `open()` | UTF-8 encoding |

Text is chunked at **1000 characters with 200-character overlap** and stored in ChromaDB with source metadata.

---

### Data Fetching Decision Logic

The chatbot's decision-making is **agentic** — it does not follow a hardcoded flowchart:

1. The LLM (`llama3.2`) is provided with a list of tool definitions (names + descriptions).
2. When a user asks a question, the LLM analyses the intent.
3. **Document queries** → LLM calls `retrieve_context` with the user's question.
4. **HR / vacation data** → LLM calls `get_total_vacation_days` for real numbers.
5. **Multi-step execution** → The orchestrator allows up to 10 tool-call rounds, enabling the LLM to, for example, load a document, search it, and check HR records in a single user turn.

The system prompt enforces strict ordering:
- If a System Note with a file path is present → `load_document` FIRST
- Then → `retrieve_context` with the user's question

---

### Integration with External Services

Communication uses the **stdio MCP transport**: the Next.js process pipes JSON-RPC messages into the standard input/output of an ephemeral Python MCP server process (one per request).

**Mock HR Service:** The `get_total_vacation_days` tool simulates a real API call via a local mock dictionary. In a production environment, this would be replaced by an authenticated REST or GraphQL call to an HR platform (e.g., Workday or BambooHR).

---

## What Would Be Improved With More Time

| Area | Improvement |
|---|---|
| **Persistent sessions** | Store conversation history per user session in a database |
| **OCR support** | Add Tesseract for scanned/image-based PDFs |
| **Enhanced RAG** | HyDE (Hypothetical Document Embeddings) or re-ranking for better retrieval |
| **Authentication** | Add auth to tool execution and file upload endpoints |
| **Streaming** | Stream token-by-token from Ollama for a more responsive UI |
| **Component splitting** | Break `ChatUI.tsx` into `ChatHeader`, `MessageList`, and `ChatInput` components |
| **Real HR integration** | Replace mock with an authenticated external HR API |
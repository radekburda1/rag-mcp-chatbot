# MCP Demo — Local Document Chatbot

A chatbot that answers questions about uploaded PDF/TXT documents and fetches live HR data, powered by a local LLM (Ollama), a ChromaDB vector store, and an MCP backend.

```
┌─────────────────────────┐        stdio / MCP        ┌──────────────────────────┐
│   Next.js Frontend      │ ◄───────────────────────► │  Python FastMCP Backend  │
│   (chat UI + API)       │                           │  (RAG tools + ChromaDB)  │
└────────────┬────────────┘                           └──────────────────────────┘
             │  HTTP
             ▼
        Ollama (llama3.2)
```

---

## Prerequisites

| Requirement | Version | Install |
|---|---|---|
| Node.js | ≥ 18 | [nodejs.org](https://nodejs.org) |
| Python | ≥ 3.13 | [python.org](https://python.org) |
| [uv](https://github.com/astral-sh/uv) | latest | `curl -LsSf https://astral.sh/uv/install.sh \| sh` |
| [Ollama](https://ollama.com) | latest | [ollama.com](https://ollama.com) |

---

## Quick Start

### 1. Pull the LLM

```bash
ollama pull llama3.2
```

### 2. Start Ollama

```bash
make ollama
```

### 3. Start the MCP Backend

> This installs the Python virtual environment and starts the FastMCP server. Keep this running in a separate terminal.

```bash
make backend
```

### 4. Start the Frontend (opens on http://localhost:3000)

> This also wipes any leftover ChromaDB data, so you always start clean.

```bash
make frontend
```

---

## All Make Targets

```
make frontend     Start the Next.js dev server (auto-cleans ChromaDB first)
make backend      Set up Python venv and start the FastMCP backend server
make ollama       Start Ollama with llama3.2
make logs         Tail the MCP server log in real time
make clean        Remove build artifacts, uploads, and ChromaDB
make clean-chroma Remove only ChromaDB and uploaded files
make clean-all    Deep clean (includes node_modules and Python venv)
make list         List all available targets
```

---

## Usage

1. Open **http://localhost:3000**
2. Click **Upload Document** and select a PDF or TXT file
3. Type your question and press **Send**
4. Click **Reset Context** in the header to start over with a new document

### Example Documents

Sample documents are in `mcp_backend/example_documents/`:

| File | Description |
|---|---|
| `Martin Kowalski — Vacations Current Year.pdf` | Vacation log for Martin Kowalski |
| `vacations_alice.txt` | Vacation log for Alice |
| `AWS Certified Developer - Associate.pdf` | AWS certification details |

---

## Project Structure

```
mcp_demo/
├── frontend/                  # Next.js app
│   ├── src/
│   │   ├── app/
│   │   │   ├── api/
│   │   │   │   ├── chat/      # Main chat endpoint (tool loop + Ollama)
│   │   │   │   ├── reset/     # Context reset endpoint
│   │   │   │   └── upload/    # File upload endpoint
│   │   │   └── page.tsx
│   │   └── components/
│   │       └── ChatUI.tsx     # Chat interface
│   └── uploads/               # Uploaded files (gitignored)
│
├── mcp_backend/
│   ├── server.py              # FastMCP server with RAG tools
│   ├── example_documents/     # Sample PDF/TXT files for testing
│   └── chroma_db/             # ChromaDB vector store (gitignored)
│
└── Makefile
```

---

## How It Works

1. **Upload** — The file is saved to `frontend/uploads/` and its path is injected into the next chat message as a System Note.
2. **Load** — The LLM detects the System Note and calls `load_document`, which extracts text, chunks it, and ingests it into ChromaDB.
3. **Query** — For every user question, the LLM calls `retrieve_context` to fetch the top-3 relevant chunks from the vector store.
4. **Dynamic data** — For questions about vacation allowances, the LLM calls `get_total_vacation_days` to fetch live data from the mock HR service.
5. **Answer** — The LLM synthesizes all retrieved data into a concise response.

---

## Monitoring

```bash
make logs           # tail -f mcp_backend/mcp_server.log
```

The log records every tool call with its arguments, result, and any errors.

.PHONY: ollama backend frontend

# Run the local Ollama LLM
ollama:
	ollama run llama3.2

# Run the Python FastMCP Backend (Server)
backend:
	cd mcp_backend && .venv/bin/python server.py

# Run the Next.js Frontend Client
frontend:
	cd frontend && npm run dev

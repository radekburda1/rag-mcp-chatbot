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

# Cleanup generated files and caches
clean:
	rm -rf frontend/.next
	rm -rf frontend/uploads
	rm -rf mcp_backend/chroma_db

# Deep cleanup including dependencies
clean-all: clean
	rm -rf frontend/node_modules
	rm -rf mcp_backend/.venv

.PHONY: ollama backend frontend logs list help clean clean-chroma clean-all

# Default target
help: list

# List all available targets
list:
	@echo "Available make targets:"
	@awk '/^[a-zA-Z_-]+:/ { \
		helpMessage = match(lastLine, /^# (.*)/); \
		if (helpMessage) { \
			helpCommand = substr($$1, 0, index($$1, ":")-1); \
			helpDesc = substr(lastLine, RSTART + 2, RLENGTH); \
			printf "  \033[36m%-15s\033[0m %s\n", helpCommand, helpDesc; \
		} \
	} \
	{ lastLine = $$0 }' $(MAKEFILE_LIST) | sort

# Internal: Install backend dependencies if missing
mcp_backend/.venv: mcp_backend/pyproject.toml mcp_backend/uv.lock
	@echo "Setting up Python virtual environment..."
	cd mcp_backend && uv sync

# Internal: Install frontend dependencies if missing
frontend/node_modules: frontend/package.json
	@echo "Installing frontend dependencies..."
	cd frontend && npm install

# Run the local Ollama LLM
ollama:
	ollama run llama3.2

# Run the Python FastMCP Backend (Server)
backend: mcp_backend/.venv
	cd mcp_backend && .venv/bin/python server.py

# Watch MCP server logs in real time
logs:
	@test -f mcp_backend/mcp_server.log || (echo "No log file yet — start the backend first." && exit 1)
	tail -f mcp_backend/mcp_server.log

# Clean ChromaDB vector store (runs automatically before frontend)
clean-chroma:
	@echo "Clearing ChromaDB vector store..."
	@rm -rf frontend/chroma_db mcp_backend/chroma_db frontend/uploads
	@mkdir -p frontend/uploads
	@echo "Done."

# Run the Next.js Frontend Client (always starts with a clean vector store)
frontend: clean-chroma frontend/node_modules
	cd frontend && npm run dev

# Cleanup generated files and caches
clean:
	rm -rf frontend/.next
	rm -rf frontend/uploads
	rm -rf frontend/chroma_db
	rm -rf mcp_backend/chroma_db

# Deep cleanup including dependencies
clean-all: clean
	rm -rf frontend/node_modules
	rm -rf mcp_backend/.venv

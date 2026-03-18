import os
import logging
import chromadb
from mcp.server.fastmcp import FastMCP
from pypdf import PdfReader

# --- Logging Setup ---
# NOTE: MCP uses stdout for protocol messages, so we log to stderr + file.
log_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "mcp_server.log")
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    handlers=[
        logging.StreamHandler(stream=__import__('sys').stderr),
        logging.FileHandler(log_path, encoding="utf-8"),
    ],
)
logger = logging.getLogger("mcp_server")

# Initialize FastMCP Server
mcp = FastMCP("rag-demo-server")

# Initialize ChromaDB client (persistent storage in current dir)
chroma_client = chromadb.PersistentClient(path="./chroma_db")
collection = chroma_client.get_or_create_collection(name="documents")

def _chunk_text(text: str, chunk_size: int = 1000, overlap: int = 200) -> list[str]:
    """Helper function to chunk text into smaller pieces."""
    chunks = []
    start = 0
    while start < len(text):
        end = start + chunk_size
        chunks.append(text[start:end])
        start = end - overlap
    return chunks

@mcp.tool()
def load_document(file_path: str = "", path: str = "", document_id: str = "") -> str:
    """Reads a PDF or TXT file from the given path, chunks the text, and ingests it into a local ChromaDB vector store.
    
    Args:
        file_path: Absolute path to the document file.
        
    Returns:
        Status message about the loaded document.
    """
    actual_path = file_path or path or document_id
    logger.info("load_document called | resolved path: %s", actual_path)
    if not actual_path:
        logger.warning("load_document: no file_path provided")
        return "Error: file_path must be provided."
        
    if not os.path.exists(actual_path):
        logger.error("load_document: file not found at %s", actual_path)
        
    try:
        text = ""
        if actual_path.lower().endswith('.pdf'):
            reader = PdfReader(actual_path)
            for page in reader.pages:
                text += page.extract_text() + "\n"
        elif actual_path.lower().endswith('.txt'):
            with open(actual_path, 'r', encoding='utf-8') as f:
                text = f.read()
        else:
            return f"Error: Unsupported file type. Only PDF and TXT are supported."
            
        if not text.strip():
            return "Error: Extracted text is empty."
            
        chunks = _chunk_text(text)
        
        # Prepare data for ChromaDB
        ids = [f"{os.path.basename(actual_path)}_chunk_{i}" for i in range(len(chunks))]
        metadatas = [{"source": actual_path, "chunk_index": i} for i in range(len(chunks))]
        
        # Add to collection (Chroma automatically embeds using a default model if none specified)
        collection.add(
            documents=chunks,
            metadatas=metadatas,
            ids=ids
        )
        
        logger.info("load_document: ingested %d chunks from %s", len(chunks), os.path.basename(actual_path))
        return f"Successfully loaded and chunked {os.path.basename(actual_path)} into {len(chunks)} chunks."
        
    except Exception as e:
        logger.exception("load_document: error processing %s", actual_path)
        return f"Error loading document: {str(e)}"

@mcp.tool()
def retrieve_context(query: str = "", document_id: str = "", doc_id: str = "", q: str = "", text: str = "") -> str:
    """Queries the ChromaDB vector store to find the most relevant document chunks based on the user's query and returns them as a string.
    
    Args:
        query: The user's question or search terms.
        
    Returns:
        A string containing the most relevant text chunks found in the connected documents.
    """
    logger.info("retrieve_context called | query: %r | document_id: %r | doc_id: %r", query, document_id, doc_id)
    try:
        actual_query = query or document_id or doc_id or q or text
        if not actual_query:
            logger.warning("retrieve_context: no query provided")
            return "Error: query must be provided."
            
        results = collection.query(
            query_texts=[actual_query],
            n_results=3  # Retrieve top 3 most relevant chunks
        )
        
        if not results['documents'] or not results['documents'][0]:
            logger.info("retrieve_context: no results found for query: %r", actual_query)
            return "No relevant context found."
            
        # Format the results into a single string
        context = ""
        for i, doc in enumerate(results['documents'][0]):
            metadata = results['metadatas'][0][i]
            source = metadata.get('source', 'Unknown source')
            context += f"--- Source: {source} ---\n{doc}\n\n"
            
        logger.info("retrieve_context: returning %d chunks", len(results['documents'][0]))
        return context
        
    except Exception as e:
        logger.exception("retrieve_context: error during query")
        return f"Error retrieving context: {str(e)}"

@mcp.tool()
def get_total_vacation_days(employee_id: str = "", name: str = "", id: str = "") -> str:
    """Mock tool that fetches external dynamic information about an employee's total allowed vacation days.
    
    Args:
        employee_id: The ID or Name of the employee.
        
    Returns:
        The total number of vacation days they have per year.
    """
    logger.info("get_total_vacation_days called | employee_id: %r", employee_id or name or id)
    actual_id = employee_id or name or id
    if not actual_id:
         return "Error: employee_id must be provided."

    # Mock data lookup
    mock_db = {
        "alice": 25,
        "bob": 20,
        "charlie": 30
    }
    
    emp_key = actual_id.lower().strip()
    total_days = mock_db.get(emp_key, 25) # Default 25
    logger.info("get_total_vacation_days: %s -> %d days", actual_id, total_days)
    
    return f"Employee {actual_id} has a total of {total_days} vacation days available per year."

import shutil

@mcp.tool()
def clear_context() -> str:
    """Clears all loaded documents and their embeddings from the vector store, effectively resetting the chatbot's memory.
    It also physically deletes the chroma_db directory and the frontend uploads directory.
    
    Returns:
        Status message confirming the context has been cleared.
    """
    logger.info("clear_context called")
    global collection
    try:
        # --- Reset the vector store ---
        # Delete and recreate the collection via the SAME client.
        # DO NOT delete the chroma_db directory: the existing client holds open
        # SQLite file handles, so rmtree + new PersistentClient causes a
        # "readonly database" error (SQLite lock not released in time).
        try:
            chroma_client.delete_collection(name="documents")
            logger.info("clear_context: ChromaDB collection deleted")
        except Exception as e:
            logger.warning("clear_context: could not delete collection (may not exist): %s", e)

        collection = chroma_client.get_or_create_collection(name="documents")
        logger.info("clear_context: ChromaDB collection recreated")

        # --- Wipe the uploads directory ---
        base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        uploads_dir = os.path.join(base_dir, "frontend", "uploads")
        if os.path.exists(uploads_dir):
            try:
                shutil.rmtree(uploads_dir)
                os.makedirs(uploads_dir, exist_ok=True)
                logger.info("clear_context: uploads folder cleared")
            except Exception as e:
                logger.warning("clear_context: could not clear uploads: %s", e)

        logger.info("clear_context: context cleared successfully")
        return "Context successfully cleared, vector store reset, and uploads folder emptied."
    except Exception as e:
        logger.exception("clear_context: error during context clear")
        return f"Error clearing context: {str(e)}"

if __name__ == "__main__":
    mcp.run()

import os
import chromadb
from mcp.server.fastmcp import FastMCP
from pypdf import PdfReader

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
def load_document(file_path: str) -> str:
    """Reads a PDF or TXT file from the given path, chunks the text, and ingests it into a local ChromaDB vector store.
    
    Args:
        file_path: Absolute path to the document file.
        
    Returns:
        Status message about the loaded document.
    """
    if not os.path.exists(file_path):
        return f"Error: File not found at {file_path}"
        
    try:
        text = ""
        if file_path.lower().endswith('.pdf'):
            reader = PdfReader(file_path)
            for page in reader.pages:
                text += page.extract_text() + "\n"
        elif file_path.lower().endswith('.txt'):
            with open(file_path, 'r', encoding='utf-8') as f:
                text = f.read()
        else:
            return f"Error: Unsupported file type. Only PDF and TXT are supported."
            
        if not text.strip():
            return "Error: Extracted text is empty."
            
        chunks = _chunk_text(text)
        
        # Prepare data for ChromaDB
        ids = [f"{os.path.basename(file_path)}_chunk_{i}" for i in range(len(chunks))]
        metadatas = [{"source": file_path, "chunk_index": i} for i in range(len(chunks))]
        
        # Add to collection (Chroma automatically embeds using a default model if none specified)
        collection.add(
            documents=chunks,
            metadatas=metadatas,
            ids=ids
        )
        
        return f"Successfully loaded and chunked {os.path.basename(file_path)} into {len(chunks)} chunks."
        
    except Exception as e:
        return f"Error loading document: {str(e)}"

@mcp.tool()
def retrieve_context(query: str) -> str:
    """Queries the ChromaDB vector store to find the most relevant document chunks based on the user's query and returns them as a string.
    
    Args:
        query: The user's question or search terms.
        
    Returns:
        A string containing the most relevant text chunks found in the connected documents.
    """
    try:
        results = collection.query(
            query_texts=[query],
            n_results=3  # Retrieve top 3 most relevant chunks
        )
        
        if not results['documents'] or not results['documents'][0]:
            return "No relevant context found."
            
        # Format the results into a single string
        context = ""
        for i, doc in enumerate(results['documents'][0]):
            metadata = results['metadatas'][0][i]
            source = metadata.get('source', 'Unknown source')
            context += f"--- Source: {source} ---\n{doc}\n\n"
            
        return context
        
    except Exception as e:
        return f"Error retrieving context: {str(e)}"

@mcp.tool()
def get_total_vacation_days(employee_id: str) -> str:
    """Mock tool that fetches external dynamic information about an employee's total allowed vacation days.
    
    Args:
        employee_id: The ID or Name of the employee.
        
    Returns:
        The total number of vacation days they have per year.
    """
    # Mock data lookup
    mock_db = {
        "alice": 25,
        "bob": 20,
        "charlie": 30
    }
    
    emp_key = employee_id.lower().strip()
    total_days = mock_db.get(emp_key, 25) # Default 25
    
    return f"Employee {employee_id} has a total of {total_days} vacation days available per year."

if __name__ == "__main__":
    mcp.run()

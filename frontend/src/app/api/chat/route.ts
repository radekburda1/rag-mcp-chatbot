import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { join } from 'path';
import ollama from 'ollama';

async function getMcpClient() {
  const customPythonPath = "/Users/burdas/dev/mcp_demo/mcp_backend/.venv/bin/python";
  const serverPath = join(process.cwd(), "..", "mcp_backend", "server.py");

  const transport = new StdioClientTransport({
    command: customPythonPath,
    args: [serverPath],
  });

  const client = new Client(
    { name: "nextjs-client", version: "1.0.0" },
    { capabilities: {} }
  );

  await client.connect(transport);
  return client;
}

export async function POST(req: Request) {
  const { messages } = await req.json();

  let mcpClient: Client | null = null;
  
  try {
    mcpClient = await getMcpClient();

    const apiTools: any[] = [
      {
        type: 'function',
        function: {
          name: 'load_document',
          description: 'Reads a PDF or TXT file from the given path, chunks the text, and ingests it into a local ChromaDB vector store. Returns a status message.',
          parameters: {
             type: "object",
             properties: {
                file_path: { type: "string", description: "Absolute path to the document file." }
             },
             required: ["file_path"]
          }
        }
      },
      {
        type: 'function',
        function: {
          name: 'retrieve_context',
          description: "Queries the ChromaDB vector store to find the most relevant document chunks based on the user's query and returns them as a string.",
          parameters: {
             type: "object",
             properties: {
                query: { type: "string", description: "The user's question or search terms." }
             },
             required: ["query"]
          }
        }
      },
      {
        type: 'function',
        function: {
          name: 'get_total_vacation_days',
          description: "Mock tool that fetches external dynamic information about an employee's total allowed vacation days.",
          parameters: {
             type: "object",
             properties: {
                employee_id: { type: "string", description: "The ID or Name of the employee." }
             },
             required: ["employee_id"]
          }
        }
      }
    ];

    const systemInstruction = `You are a helpful AI assistant connected to a document retrieval system and HR database.
    If the user uploads a document, you will get a message with the absolute file path. You MUST immediately call the load_document tool with that exact path.
    Always use the retrieve_context tool to search for context when the user asks questions about the loaded document.
    Ensure you synthesize the context provided into a clear, concise answer.`;

    const chatMessages = [
      { role: "system", content: systemInstruction },
      ...messages
    ];

    let currentMessage = null;
    let toolCallRound = 0;

    // We allow up to 10 tool call rounds to handle multiple documents and context retrievals.
    while (toolCallRound < 10) {
      const response = await ollama.chat({
        model: 'llama3.2', // make sure this model exists locally
        messages: chatMessages,
        tools: apiTools,
        stream: false,
      });

      currentMessage = response.message;
      chatMessages.push(currentMessage);

      if (!currentMessage.tool_calls || currentMessage.tool_calls.length === 0) {
        // AI has finished using tools and provided the final response text
        break;
      }
      
      for (const toolCall of currentMessage.tool_calls) {
        let toolResponse = "";
        console.log("LLM invoked tool: ", toolCall.function.name, toolCall.function.arguments);
        try {
          const result = await mcpClient.callTool({
            name: toolCall.function.name,
            arguments: toolCall.function.arguments
          });
          toolResponse = ((result as any).content[0] as any).text || "Success";
        } catch (e: any) {
             console.error(`Tool error (${toolCall.function.name}):`, e);
             toolResponse = `Error executing tool: ${e.message}`;
        }
        
        chatMessages.push({
           role: 'tool',
           content: toolResponse,
           name: toolCall.function.name
        });
      }

      toolCallRound++;
    }

    return new Response(currentMessage!.content, {
        headers: { "Content-Type": "text/plain" }
    });

  } catch (error: any) {
    console.error("Chat API Error:", error);
    return new Response(JSON.stringify({ error: `Failed to process chat: ${error.message}` }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}

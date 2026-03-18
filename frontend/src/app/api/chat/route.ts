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
      },
      {
        type: 'function',
        function: {
          name: 'clear_context',
          description: "Completely wipes the chat memory and the document vector store. Use this if the user wants to start over.",
          parameters: {
             type: "object",
             properties: {},
             required: []
          }
        }
      }
    ];

    const systemInstruction = `You are a helpful AI assistant with access to document retrieval and HR database tools.

STRICT RULES — follow in order:
1. If you receive a message containing "System Note" with a file path, you MUST call load_document with that EXACT path FIRST, before doing anything else.
2. Only after load_document succeeds, call retrieve_context with the user's question to search for relevant information.
3. When asked about total vacation days or yearly allowances, call get_total_vacation_days — never guess these numbers.
4. Always base your answer strictly on tool results. Never fabricate or infer data.
5. Never output raw JSON, tool calls, or tags like <|python_tag|> to the user.`;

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

      // --- FALLBACK PARSER ---
      // Some Llama models emit tool calls as raw <|python_tag|> text instead of
      // structured function calls. Detect and parse them here so they are never
      // shown to the user.
      if ((!currentMessage.tool_calls || currentMessage.tool_calls.length === 0) && currentMessage.content) {
        const pythonTagMatch = currentMessage.content.match(/<\|python_tag\|>\s*(\{[\s\S]*?\})\s*(?:<\|eom_id\|>|$)/);
        const rawJsonMatch = !pythonTagMatch && currentMessage.content.match(/^\s*(\{"name"\s*:[\s\S]*?\})\s*$/);
        const bestMatch = pythonTagMatch || rawJsonMatch;

        if (bestMatch) {
          try {
            const parsed = JSON.parse(bestMatch[1].trim());
            if (parsed.name) {
              console.log("Fallback: detected raw tool call for", parsed.name);
              // Normalise between {"parameters": …} and {"arguments": …}
              const args = parsed.parameters ?? parsed.arguments ?? {};
              currentMessage = {
                ...currentMessage,
                content: "",
                tool_calls: [{ function: { name: parsed.name, arguments: args } }],
              } as any;
            }
          } catch (e) {
            console.error("Fallback tool call parse failed:", e);
          }
        }
      }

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
          console.log("Tool response: ", toolResponse);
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

    // Strip any lingering tool tags / raw JSON from the final content before
    // sending it to the user.
    const rawContent = currentMessage!.content ?? "";
    let cleanContent = rawContent
      .replace(/<\|python_tag\|>[\s\S]*?(?:<\|eom_id\|>|$)/g, "")
      .replace(/^\s*\{"name"\s*:[\s\S]*\}\s*$/g, "")
      .trim();

    // If the model finished tool calls but produced no text, do one final
    // synthesis call WITHOUT tools to force it to summarise the results.
    if (!cleanContent) {
      console.log("Empty content after tool loop — forcing synthesis round.");
      const synthResponse = await ollama.chat({
        model: 'llama3.2',
        messages: [
          ...chatMessages,
          {
            role: "user",
            content: "Based on the information retrieved above, please answer the user's question in a clear and concise way."
          }
        ],
        stream: false,
        // No tools — force a plain text answer
      });
      cleanContent = (synthResponse.message.content ?? "").trim();
    }

    return new Response(cleanContent || "Sorry, I could not generate a response. Please try again.", {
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

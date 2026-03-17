const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
const { StdioClientTransport } = require("@modelcontextprotocol/sdk/client/stdio.js");

async function main() {
  const customPythonPath = "/Users/burdas/dev/mcp_demo/mcp_backend/.venv/bin/python";
  const serverPath = "/Users/burdas/dev/mcp_demo/mcp_backend/server.py";

  const transport = new StdioClientTransport({
    command: customPythonPath,
    args: [serverPath],
  });

  const client = new Client(
    { name: "test-client", version: "1.0.0" },
    { capabilities: { tools: {} } }
  );

  console.log("Connecting...");
  await client.connect(transport);
  console.log("Connected.");
  
  const tools = await client.listTools();
  console.log("Tools:", tools);

  console.log("Calling load_document...");
  try {
     const res1 = await client.callTool({
       name: "load_document",
       arguments: { file_path: "/tmp/test_document.txt" }
     });
     console.log("load_document result:", res1);
  } catch (e) {
     console.error("load_document error:", e);
  }
  
  console.log("Calling retrieve_context...");
  try {
     const res2 = await client.callTool({
       name: "retrieve_context",
       arguments: { query: "treasure" }
     });
     console.log("retrieve_context result:", res2);
  } catch (e) {
     console.error("retrieve_context error:", e);
  }
  process.exit(0);
}
main();

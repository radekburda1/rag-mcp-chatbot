import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { join } from 'path';
import { NextResponse } from 'next/server';

async function getMcpClient() {
  const customPythonPath = "/Users/burdas/dev/mcp_demo/mcp_backend/.venv/bin/python";
  const serverPath = join(process.cwd(), "..", "mcp_backend", "server.py");

  const transport = new StdioClientTransport({
    command: customPythonPath,
    args: [serverPath],
  });

  const client = new Client(
    { name: "nextjs-reset-client", version: "1.0.0" },
    { capabilities: {} }
  );

  await client.connect(transport);
  return client;
}

export async function POST() {
  try {
    const mcpClient = await getMcpClient();
    await mcpClient.callTool({
      name: "clear_context",
      arguments: {}
    });
    return NextResponse.json({ success: true, message: "Backend context cleared." });
  } catch (error: any) {
    console.error("Reset API Error:", error);
    return NextResponse.json({ error: `Failed to reset: ${error.message}` }, { status: 500 });
  }
}

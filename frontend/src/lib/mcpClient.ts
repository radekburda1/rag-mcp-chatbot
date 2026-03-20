import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { join } from 'path';

export async function getMcpClient(clientName = 'nextjs-client'): Promise<Client> {
  const pythonPath = join(process.cwd(), '..', 'mcp_backend', '.venv', 'bin', 'python');
  const serverPath = join(process.cwd(), '..', 'mcp_backend', 'server.py');

  const transport = new StdioClientTransport({
    command: pythonPath,
    args: [serverPath],
  });

  const client = new Client(
    { name: clientName, version: '1.0.0' },
    { capabilities: {} }
  );

  await client.connect(transport);
  return client;
}

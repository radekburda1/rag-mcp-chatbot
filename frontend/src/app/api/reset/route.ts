import { NextResponse } from 'next/server';
import { getMcpClient } from '@/lib/mcpClient';

export async function POST() {
  try {
    const mcpClient = await getMcpClient('nextjs-reset-client');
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

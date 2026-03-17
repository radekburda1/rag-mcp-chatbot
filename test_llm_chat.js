import { streamText, tool } from 'ai';
import { createOllama } from 'ollama-ai-provider';
import { z } from 'zod';

const ollama = createOllama({ baseURL: 'http://localhost:11434/api' });

async function main() {
  const result = await streamText({
    model: ollama('llama3.2'),
    prompt: 'Can you use the test_tool to say hi?',
    tools: {
      test_tool: tool({
        description: 'Test tool that prints hi',
        parameters: z.object({}),
        execute: async () => {
          console.log("TOOL EXECUTED!");
          return "Tool responded with success.";
        }
      })
    },
    maxSteps: 3
  });

  for await (const chunk of result.textStream) {
    process.stdout.write(chunk);
  }
}
main().catch(console.error);

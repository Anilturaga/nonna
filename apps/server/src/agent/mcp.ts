// stdio MCP server "nonna" with one tool, run({code}). Spawned by the claude CLI (see runner.ts).
// It holds no state and touches no database: it forwards the code to the main process over loopback HTTP,
// authenticated with a token the main process passes in env.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { API_DECLARATION } from "./decl";

const url = process.env["NONNA_CODEMODE_URL"];
const token = process.env["NONNA_CODEMODE_TOKEN"];
if (!url || !token) {
  console.error("nonna mcp: NONNA_CODEMODE_URL and NONNA_CODEMODE_TOKEN are required");
  process.exit(1);
}

const DESCRIPTION = `Run JavaScript against Nonna's kitchen: read and change people, kitchen, pantry, recipes, plans, screens and the live cook session, see photos, and talk to the user. Everything the user sees or hears goes through this tool.
The code is the body of an async function. Use \`return\` to send a value back; console.log output comes back too. Keep each run small and focused; batch related reads in one run.

${API_DECLARATION}`;

const server = new McpServer({ name: "nonna", version: "0.1.0" });

const CodemodeReply = z.object({ ok: z.boolean(), output: z.string(), value: z.string(), ms: z.number(), images: z.array(z.object({ mime: z.string(), data: z.string() })).default([]) });

server.registerTool(
  "run",
  { description: DESCRIPTION, inputSchema: { code: z.string().min(1).max(50_000).describe("JavaScript: the body of an async function") } },
  async ({ code }) => {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json", "x-nonna-token": token },
        body: JSON.stringify({ code }),
      });
      if (!res.ok) return { isError: true, content: [{ type: "text", text: `codemode bridge error ${res.status}: ${await res.text()}` }] };
      const r = CodemodeReply.parse(await res.json());
      const parts = [r.output ? `console:\n${r.output}` : "", r.ok ? `return: ${r.value}` : `error: ${r.value}`].filter(Boolean);
      const images = r.images.map((i) => ({ type: "image" as const, data: i.data, mimeType: i.mime }));
      return { isError: !r.ok, content: [{ type: "text" as const, text: parts.join("\n\n") }, ...images] };
    } catch (err) {
      return { isError: true, content: [{ type: "text", text: `codemode bridge unreachable: ${err instanceof Error ? err.message : String(err)}` }] };
    }
  },
);

await server.connect(new StdioServerTransport());

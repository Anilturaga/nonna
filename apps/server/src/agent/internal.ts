// Loopback-only HTTP listener for the MCP subprocess: POST /internal/codemode { code } -> sandbox result.
// Separate from the public server so it can never be reached from outside 127.0.0.1.
import { z } from "zod";
import { env } from "../env";
import { callHost } from "./api";
import { runner } from "./runner";
import { sketcher } from "./sketcher";
import { runSandboxed } from "./sandbox";

const Body = z.object({ code: z.string().min(1).max(50_000) });

export function startInternal(): string {
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: env.internalPort,
    async fetch(req) {
      const url = new URL(req.url);
      if (req.method !== "POST" || url.pathname !== "/internal/codemode") return new Response("not found", { status: 404 });
      // Nonna's own session, or the background sketcher (its own token, its own narrow context)
      const token = req.headers.get("x-nonna-token");
      const sketch = sketcher.ctxFor(token);
      if (!sketch && !runner.checkToken(token)) return new Response("forbidden", { status: 403 });
      const ctx = sketch ?? runner.current();
      if (!ctx) return Response.json({ ok: false, output: "", value: "no agent run is active", ms: 0 });
      const parsed = Body.safeParse(await req.json().catch(() => null));
      if (!parsed.success) return Response.json({ ok: false, output: "", value: "body must be { code: string }", ms: 0 });
      ctx.images = [];
      const result = await runSandboxed(parsed.data.code, (name, args) => callHost(ctx, name, args));
      const images = ctx.images;
      ctx.images = [];
      return Response.json({ ...result, images });
    },
  });
  const url = `http://127.0.0.1:${server.port}/internal/codemode`;
  runner.configure(url);
  sketcher.configure(url);
  return url;
}

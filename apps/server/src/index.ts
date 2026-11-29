import { relative, resolve } from "node:path";
import { serveStatic } from "hono/bun";
import { startInternal } from "./agent/internal";
import { runner } from "./agent/runner";
import { app } from "./app";
import { authEnabled } from "./auth";
import { runMigrations } from "./db/client";
import { env } from "./env";
import { seed } from "./seed";

runMigrations();
const s = seed();
if (s.seeded) console.log("[seed] fresh database seeded");

const codemodeUrl = startInternal();

if (env.isProd) {
  // serveStatic resolves `root` against cwd, so pass a cwd-relative path.
  const root = relative(process.cwd(), resolve(import.meta.dir, "../../web/dist")) || ".";
  app.use("*", serveStatic({ root }));
  app.get("*", serveStatic({ root, path: "index.html" }));
}

// idleTimeout must outlast the 15s SSE heartbeat
const server = Bun.serve({ port: env.port, fetch: app.fetch, idleTimeout: 60 });
console.log(`nonna server listening on ${server.url} (${env.isProd ? "production" : "development"}); auth ${authEnabled() ? "on" : "off"}; codemode ${codemodeUrl}`);
runner.warm();

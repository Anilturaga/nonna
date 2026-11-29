import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

/** All server configuration comes from env. See README "Environment". */
function str(name: string): string | undefined {
  const v = process.env[name];
  return v === undefined || v === "" ? undefined : v;
}

const dataDir = resolve(str("DATA_DIR") ?? "./data");
mkdirSync(dataDir, { recursive: true });

export const env = {
  port: Number(str("PORT") ?? 8080),
  isProd: str("NODE_ENV") === "production",
  dataDir,
  dbPath: resolve(str("DB_PATH") ?? `${dataDir}/nonna.db`),
  /** unset = auth off (dev) */
  passcode: str("NONNA_PASSCODE"),
  /** loopback-only port for the codemode bridge; 0 = pick a free port */
  internalPort: Number(str("NONNA_INTERNAL_PORT") ?? 0),
  claudeBin: str("CLAUDE_BIN") ?? "claude",
  /** model alias for the agent; haiku by default (fast, plenty for this) */
  claudeModel: str("NONNA_MODEL") ?? "haiku",
  /** set to "0" to never start the claude process (tests, CI) */
  agentEnabled: str("NONNA_AGENT") !== "0",
  /** HF_GATEWAY (Sprites connector URL) wins over HF_BASE; both are a base that `/<repo>/resolve/main/<file>` is appended to. */
  hfBase: (str("HF_GATEWAY") ?? str("HF_BASE") ?? "https://huggingface.co").replace(/\/+$/, ""),
  hfToken: str("HF_TOKEN"),
  /** the kitchen's time zone, for the agent's sense of "now" (the Sprite runs in UTC) */
  tz: str("NONNA_TZ") ?? str("TZ") ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
  /** restart the claude process after this many turns to keep its context small */
  agentMaxTurns: Number(str("NONNA_AGENT_MAX_TURNS") ?? 40),
  /** per-turn timeout */
  agentTurnTimeoutMs: Number(str("NONNA_TURN_TIMEOUT_MS") ?? 180_000),
} as const;

export const dataPath = (...parts: string[]): string => resolve(env.dataDir, ...parts);

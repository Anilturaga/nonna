# Nonna

[![Run on your own Sprite](https://img.shields.io/badge/Run_on-Fly.io_Sprites-7c3aed?style=for-the-badge)](#run-it-on-your-own-sprite)

A voice-driven cooking helper that feels like your nana. Say "Hey Nonna" (or tap the mic) and she plans a multi-dish dinner backwards from serve time. She keeps the recipe book and the fridge, runs timers, and walks you through each step. She works through the same buttons you use, and everything can be undone.

One Bun process, one SQLite file, and the Claude Code CLI on the Sprite as the agent. Speech recognition runs in the browser (Moonshine + Silero VAD), with model files pulled through the Sprites Hugging Face connector. Built for Fly.io Hacksgiving 2026.

## Develop locally

```sh
bun install
bun run dev          # server on :8080 (seeds a fresh DB at ./data) + Vite web
bun run typecheck
(cd apps/server && NONNA_AGENT=0 bun test)
```

## Environment

| Var | Default | What |
|---|---|---|
| `PORT` | `8080` | public HTTP port |
| `NODE_ENV` | | `production` serves `apps/web/dist` |
| `DATA_DIR` | `./data` | SQLite DB, photos, assets, model/CDN cache, agent scratch dir |
| `DB_PATH` | `$DATA_DIR/nonna.db` | |
| `NONNA_PASSCODE` | unset = auth off | passcode gate for `/api/*`, `/models/*`, `/cdn/*` (httpOnly signed cookie, 60 days) |
| `NONNA_SECRET` | random, persisted in `$DATA_DIR/.cookie-secret` | cookie signing key |
| `NONNA_TZ` / `TZ` | system | the kitchen's time zone, for the agent's clock (the Sprite runs in UTC) |
| `NONNA_AGENT` | on | `0` never starts `claude` (tests, CI) |
| `NONNA_MODEL` | CLI default | e.g. `sonnet` or `haiku` for lower latency |
| `CLAUDE_BIN` | `claude` | path to the Claude Code CLI |
| `NONNA_AGENT_MAX_TURNS` | `40` | restart the long-lived `claude` after N turns (keeps context small) |
| `NONNA_TURN_TIMEOUT_MS` | `180000` | per-turn timeout |
| `NONNA_INTERNAL_PORT` | `0` (random) | loopback-only codemode bridge port |
| `HF_GATEWAY` | unset | Sprites Hugging Face connector, `https://api.sprites.dev/v1/gateway/huggingface/<connection_id>`; wins over `HF_BASE` |
| `HF_BASE` | `https://huggingface.co` | Hub base for `/models/*` |
| `HF_TOKEN` | unset | sent as a bearer token to the Hub (not needed through the gateway) |

## Run it on your own Sprite

You need a Fly.io account and a Claude subscription. Nonna's agent is the Claude Code CLI that comes with every Sprite, running on your own login. There is no API key.

1. **Install the CLI and create a Sprite** (on your machine):
   ```sh
   curl -fsSL https://sprites.dev/install.sh | sh
   sprite login
   sprite create nonna
   ```
2. **Connectors** (optional, recommended). In the Fly.io dashboard, go to Sprites → Connectors. Add:
   - **Hugging Face** (a read token with Hub access): the voice models are fetched through it.
   - **GitHub**: `setup.sh` pulls the code through it.

   Give each an access policy that allows your Sprite. Without them, the setup falls back to huggingface.co and github.com.
3. **Log Claude in, then install**:
   ```sh
   sprite console -s nonna
   claude            # finish the login, then /exit
   curl -fsSL https://raw.githubusercontent.com/Anilturaga/nonna/main/scripts/setup.sh | NONNA_TZ=America/Los_Angeles bash
   ```
   This installs bun if it is missing, builds, and runs Nonna as the Sprite's `web` service on :8080. Run it again to update. The previous copy is kept as `~/nonna.prev-<time>`, and your data stays in `~/nonna-data`.
4. **Open it** at `sprite url -s nonna`. It is best on an iPad in landscape, but a laptop works. By default the URL is private to your Fly org. To make it public, run `sprite url update --auth public -s nonna` and set `NONNA_PASSCODE` when you run `setup.sh`.

`scripts/deploy-sprite.sh` is the other way in. It builds on your machine and pushes the tree over `sprite exec`.

## Server map (`apps/server/src`)

- `db/`, `repo/`: storage. `doc_versions` is versioned and append-only (SQLite triggers reject UPDATE/DELETE). A delete writes a tombstone and a restore writes a copy. Pantry, cook, photo, asset and run logs are append-only. Pantry stock and cook state are derived at read time.
- `scheduler/`: the pure, deterministic multi-dish list scheduler (backwards from serve time) and `replan`. Run `bun test`.
- `agent/`:
  - `runner.ts` keeps one long-lived `claude -p --input-format stream-json` process.
  - `mcp.ts` is the stdio MCP server with one tool, `run({code})`.
  - `internal.ts` is the loopback-only codemode bridge.
  - `sandbox.ts` runs QuickJS.
  - `api.ts` holds the Zod-validated host functions; `decl.ts` holds the TS declaration the model sees.
- `ops.ts`: shared write paths. Screens are validated as OpenUI Lang and scene-part SVG is sanitised.
- `models.ts`: fetch-once disk cache for `/models/*` (Hugging Face) and `/cdn/npm/*` (jsDelivr, pinned versions only), with Range support.
- `seed.ts`: idempotent boot seed from `packages/shared/src/seed`. It includes the in-progress "Thanksgiving, for six", paused mid-gravy.

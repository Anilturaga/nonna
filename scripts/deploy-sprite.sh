#!/usr/bin/env bash
# Build locally, sync to the Sprite, (re)create the `web` service.
#
#   SPRITE=nonna NONNA_PASSCODE=... HF_GATEWAY=... scripts/deploy-sprite.sh
#
# Needs: the `sprite` CLI, logged in (`sprite login`), and a Sprite created (`sprite create nonna`).
# The app lives in $REMOTE_DIR; data (SQLite, photos, model cache) in $REMOTE_DATA, outside the synced tree,
# so a deploy never touches it.
set -euo pipefail

SPRITE="${SPRITE:-nonna}"
REMOTE_DIR="${REMOTE_DIR:-/home/sprite/nonna}"
REMOTE_DATA="${REMOTE_DATA:-/home/sprite/nonna-data}"
APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"

run() { sprite exec -s "$SPRITE" -- "$@"; }

echo "==> typecheck, test, build (local)"
cd "$APP_DIR"
bun install --frozen-lockfile
bun run typecheck
(cd apps/server && NONNA_AGENT=0 bun test)
bun run build

echo "==> sync to sprite:$SPRITE:$REMOTE_DIR"
run mkdir -p "$REMOTE_DIR" "$REMOTE_DATA"
# stream a tarball over `sprite exec` stdin; node_modules is reinstalled remotely, data never leaves this machine
tar -C "$APP_DIR" -czf - \
  --exclude node_modules --exclude ./data --exclude .git --exclude '*.tsbuildinfo' --exclude 'apps/server/dist' \
  . | run tar -xzf - -C "$REMOTE_DIR"

echo "==> install deps on the sprite"
run bash -lc "cd '$REMOTE_DIR' && bun install --frozen-lockfile --production=false"

echo "==> (re)create the web service"
ENV_LIST="PORT=8080,NODE_ENV=production,DATA_DIR=$REMOTE_DATA"
[[ -n "${NONNA_PASSCODE:-}" ]] && ENV_LIST+=",NONNA_PASSCODE=$NONNA_PASSCODE"
[[ -n "${HF_GATEWAY:-}" ]] && ENV_LIST+=",HF_GATEWAY=$HF_GATEWAY"
[[ -n "${NONNA_TZ:-}" ]] && ENV_LIST+=",NONNA_TZ=$NONNA_TZ"
[[ -n "${NONNA_MODEL:-}" ]] && ENV_LIST+=",NONNA_MODEL=$NONNA_MODEL"
# services are config, not data: replacing the definition is fine
run bash -lc "sprite-env services list 2>/dev/null | grep -qw web && sprite-env services delete web || true"
run sprite-env services create web --cmd bun --args "$REMOTE_DIR/apps/server/src/index.ts" --env "$ENV_LIST"

echo "==> health"
sleep 3
run curl -fsS http://127.0.0.1:8080/api/health && echo
echo "Done. Public URL: sprite url -s $SPRITE"

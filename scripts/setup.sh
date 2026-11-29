#!/usr/bin/env bash
# Install (or update) Nonna on the Sprite you are in. Run it inside `sprite console`, after logging in to `claude` once:
#
#   curl -fsSL https://raw.githubusercontent.com/Anilturaga/nonna/main/scripts/setup.sh | bash
#
# Optional env: NONNA_TZ (e.g. America/Los_Angeles), NONNA_PASSCODE, NONNA_MODEL, NONNA_REPO, NONNA_REF,
# HF_GATEWAY / GITHUB_GATEWAY (otherwise found through the Sprites connector list).
#
# - Code comes from GitHub, through the Sprites GitHub connector when you have one, else straight from github.com.
# - Voice model files go through the Sprites Hugging Face connector when it forwards Hub files, else huggingface.co.
# - Nothing is ever deleted: the previous copy of the app is moved to ~/nonna.prev-<time>, data lives in ~/nonna-data.
set -euo pipefail

REPO="${NONNA_REPO:-Anilturaga/nonna}"
REF="${NONNA_REF:-main}"
APP="${NONNA_DIR:-$HOME/nonna}"
DATA="${NONNA_DATA:-$HOME/nonna-data}"
say() { printf '\n==> %s\n' "$*"; }

# ---------- tools ----------
if ! command -v bun >/dev/null 2>&1; then
  say "installing bun"
  curl -fsSL https://bun.sh/install | bash
  export PATH="$HOME/.bun/bin:$PATH"
fi
BUN="$(command -v bun)"
CLAUDE="$(command -v claude || true)"
if [[ -z "$CLAUDE" ]]; then
  echo "!! the claude CLI is not on PATH. Nonna's agent needs it (Sprites ship with it; run \`claude\` once to log in)." >&2
  exit 1
fi
# ~/.claude ships with every Sprite; the login itself leaves credentials (or an API key in the env)
if [[ ! -f "$HOME/.claude/.credentials.json" && -z "${ANTHROPIC_API_KEY:-}${CLAUDE_CODE_OAUTH_TOKEN:-}" ]]; then
  echo "!! claude has not been logged in yet. Run \`claude\`, finish the login, exit, then run this again." >&2
  exit 1
fi

# ---------- connectors ----------
connection() { # provider-substring -> gateway base url, or empty
  curl -fsS --max-time 10 https://api.sprites.dev/v1/gateway/list 2>/dev/null | "$BUN" -e '
    const want = process.argv.at(-1);
    const data = await new Response(Bun.stdin.stream()).json().catch(() => null);
    // only real connections; "available" lists every provider you could add
    const conns = Array.isArray(data?.connections) ? data.connections : [];
    const found = conns.filter((v) => String(v.provider ?? v.type ?? v.slug ?? "").toLowerCase().includes(want));
    const c = found[0];
    if (!c) process.exit(0);
    const url = c.gateway_base_url ?? c.gateway_url ?? c.url ?? c.base_url;
    const id = c.connection_id ?? c.id;
    const slug = String(c.provider ?? c.slug ?? want);
    if (url) console.log(String(url).replace(/\/+$/, ""));
    else if (id) console.log(`https://api.sprites.dev/v1/gateway/${slug}/${id}`);
  ' "$1" || true
}
GITHUB_GATEWAY="${GITHUB_GATEWAY:-$(connection github)}"
HF_GATEWAY="${HF_GATEWAY:-$(connection hugging)}"
# Hub files (`<repo>/resolve/<rev>/<file>`) sit under /hub on the Hugging Face connector
[[ -n "$HF_GATEWAY" && "$HF_GATEWAY" != */hub ]] && HF_GATEWAY="$HF_GATEWAY/hub"

# ---------- code ----------
say "fetching $REPO@$REF"
NEW="$(mktemp -d "$HOME/nonna.new-XXXX")"
if [[ -n "$GITHUB_GATEWAY" ]] && curl -fsSL "$GITHUB_GATEWAY/repos/$REPO/tarball/$REF" | tar -xz --strip-components=1 -C "$NEW" 2>/dev/null; then
  echo "   via the Sprites GitHub connector"
else
  curl -fsSL "https://codeload.github.com/$REPO/tar.gz/$REF" | tar -xz --strip-components=1 -C "$NEW"
  echo "   via github.com"
fi
if [[ -d "$APP" ]]; then
  PREV="$APP.prev-$(date +%Y%m%d-%H%M%S)"
  mv "$APP" "$PREV"
  echo "   previous copy kept at $PREV"
fi
mv "$NEW" "$APP"
mkdir -p "$DATA"

say "installing and building"
cd "$APP"
"$BUN" install --frozen-lockfile
"$BUN" run build

# ---------- Hugging Face connector ----------
if [[ -n "$HF_GATEWAY" ]]; then
  if curl -fsSL --max-time 20 "$HF_GATEWAY/onnx-community/moonshine-base-ONNX/resolve/main/config.json" 2>/dev/null | grep -q architectures; then
    echo "   voice models will come through the Sprites Hugging Face connector"
  else
    echo "   the Hugging Face connector does not forward Hub files here; using huggingface.co"
    HF_GATEWAY=""
  fi
fi

# ---------- service ----------
say "starting the web service"
ENV_LIST="PORT=8080,NODE_ENV=production,DATA_DIR=$DATA,HOME=$HOME,CLAUDE_BIN=$CLAUDE,PATH=$(dirname "$BUN"):$(dirname "$CLAUDE"):/usr/local/bin:/usr/bin:/bin"
[[ -n "$HF_GATEWAY" ]] && ENV_LIST+=",HF_GATEWAY=$HF_GATEWAY"
[[ -n "${NONNA_TZ:-}" ]] && ENV_LIST+=",NONNA_TZ=$NONNA_TZ"
[[ -n "${NONNA_PASSCODE:-}" ]] && ENV_LIST+=",NONNA_PASSCODE=$NONNA_PASSCODE"
[[ -n "${NONNA_MODEL:-}" ]] && ENV_LIST+=",NONNA_MODEL=$NONNA_MODEL"
# a service is config, not data: replacing its definition is fine
sprite-env services list 2>/dev/null | grep -qw web && sprite-env services delete web >/dev/null || true
sprite-env services create web --cmd "$BUN" --args "$APP/apps/server/src/index.ts" --env "$ENV_LIST" --http-port 8080

for _ in $(seq 1 30); do
  curl -fsS http://127.0.0.1:8080/api/health >/dev/null 2>&1 && break
  sleep 1
done
curl -fsS http://127.0.0.1:8080/api/health && echo
say "Nonna is up. Open your Sprite's URL (\`sprite url\` on your machine) on an iPad or laptop."
echo "   logs: tail -f /.sprite/logs/services/web.log"

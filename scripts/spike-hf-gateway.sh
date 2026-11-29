#!/usr/bin/env bash
# Run ON THE SPRITE (sprite console), with HF_GATEWAY set to the Hugging Face connector URL:
#   HF_GATEWAY=https://api.sprites.dev/v1/gateway/huggingface/<connection_id> bash scripts/spike-hf-gateway.sh
#
# Question: does the gateway forward Hub *file* paths (`/<repo>/resolve/<rev>/<file>`), including the redirect
# to the LFS/Xet CDN for big .onnx files and Range requests? If yes, /models/* uses HF_GATEWAY and the
# connector carries the model downloads. If not, unset HF_GATEWAY and the server fetches from huggingface.co.
set -uo pipefail

: "${HF_GATEWAY:?set HF_GATEWAY to the connector URL}"
BASE="${HF_GATEWAY%/}"
REPO="onnx-community/moonshine-base-ONNX"
TMP="$(mktemp -d)"
pass=0; fail=0

probe() { # name url [extra curl args...]
  local name="$1" url="$2"; shift 2
  local code ctype size
  IFS='|' read -r code ctype size < <(curl -sS -L -o "$TMP/out" -w '%{http_code}|%{content_type}|%{size_download}\n' "$@" "$url" 2>"$TMP/err" || echo "000|-|0")
  printf '%-34s %s  %-28s %8s bytes  %s\n' "$name" "$code" "${ctype:--}" "$size" "$url"
  echo "$code" > "$TMP/code"
}

echo "gateway: $BASE"
echo

probe "small JSON (resolve/main)" "$BASE/$REPO/resolve/main/config.json"
if [[ "$(cat "$TMP/code")" == "200" ]] && grep -q '"architectures"' "$TMP/out"; then echo "  ok: real config.json"; pass=$((pass+1)); else echo "  FAIL: $(head -c 200 "$TMP/out")"; fail=$((fail+1)); fi

probe "LFS file, first 16 bytes (Range)" "$BASE/$REPO/resolve/main/onnx/encoder_model_quantized.onnx" -H "Range: bytes=0-15"
code="$(cat "$TMP/code")"
if [[ "$code" == "206" || "$code" == "200" ]] && [[ "$(wc -c < "$TMP/out")" -ge 16 ]]; then echo "  ok: LFS bytes come through (status $code)"; pass=$((pass+1)); else echo "  FAIL: $(head -c 200 "$TMP/out")"; fail=$((fail+1)); fi

probe "no-redirect view of the LFS file" "$BASE/$REPO/resolve/main/onnx/encoder_model_quantized.onnx" --max-redirs 0 -I
echo "  (a 302 to cdn-lfs / xet is fine as long as the Range probe above passed)"

probe "Hub API (model info)" "$BASE/api/models/$REPO"
echo "  (informational: the API path may or may not be exposed)"

probe "same file direct from huggingface.co" "https://huggingface.co/$REPO/resolve/main/config.json"
echo "  (control: should be 200)"

echo
if [[ $fail -eq 0 ]]; then
  echo "VERDICT: the gateway forwards Hub file paths. Keep HF_GATEWAY set for the web service."
else
  echo "VERDICT: the gateway does NOT forward Hub file paths ($fail failed). Unset HF_GATEWAY; /models/* falls back to huggingface.co."
fi
rm -rf "$TMP"

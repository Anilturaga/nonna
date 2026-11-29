/**
 * Voice configuration: single place for model ids, asset hosts and URL overrides.
 *
 * Model files: same-origin `/models/<hf-repo>/resolve/main/<file>` (the server proxies + caches
 * Hugging Face). `?models=hf` (or VITE_MODELS_BASE=hf) goes straight to huggingface.co;
 * `?models=local` forces same-origin; default "auto" probes same-origin once and falls back to HF.
 *
 * ONNX Runtime wasm/mjs (needed by transformers.js and kokoro-js, each pinned to a different ORT
 * build): same-origin `/cdn/npm/<pkg>@<ver>/dist/...`, a mirror of jsDelivr's URL layout that the
 * server proxies + caches. Same probe/fallback: `?assets=cdn` goes straight to jsDelivr.
 * The VAD worklet + Silero onnx are bundled by Vite (`?url` imports), so they are always same-origin.
 */
import type { EnginePreference } from "./types";

export const HF_ORIGIN = "https://huggingface.co/";
export const JSDELIVR_NPM = "https://cdn.jsdelivr.net/npm/";
export const LOCAL_NPM = "/cdn/npm/";

/** Kokoro: a mature British woman. Played a touch lower and slower (TTS_PLAYBACK_RATE) so she sounds like a grandmother. */
export const DEFAULT_TTS_VOICE = "bf_emma";
export const DEFAULT_TTS_SPEED = 1.0;
/** < 1 lowers pitch and slows delivery together; 0.9 is about two semitones down. */
export const TTS_PLAYBACK_RATE = 0.9;

export const ASR_REPOS = {
  base: "onnx-community/moonshine-base-ONNX",
  tiny: "onnx-community/moonshine-tiny-ONNX",
} as const;
export type AsrSize = keyof typeof ASR_REPOS;
export const TTS_REPO = "onnx-community/Kokoro-82M-v1.0-ONNX";

/** VAD assets (worklet + Silero onnx) are fetched from `<npmBase>@ricky0123/vad-web@<ver>/dist/`. Keep in sync with package.json. */
export const VAD_WEB_VERSION = "0.0.31";

/** Nonna doesn't speak: a chime and her line in the bar replace the voice. `?tts=on` (or `?tts=webgpu`) brings Kokoro back. */
export function ttsEnabled(): boolean {
  const p = param("tts");
  return p === "on" || p === "webgpu";
}

/** `?tts=webgpu` opts into Kokoro on WebGPU (fp32, ~326 MB). Default WASM q8 (~92 MB). */
export function ttsPreferWebGpu(): boolean {
  return param("tts") === "webgpu";
}

/** `?asrdevice=wasm` forces Moonshine onto WASM even when WebGPU exists. */
export function asrPreferWebGpu(): boolean {
  return param("asrdevice") !== "wasm";
}

/** Conversation window after Nonna stops talking (no wake word needed). */
export const CONVERSATION_MS = 8000;
/** Keep the mic gated this long after TTS ends so the room echo tail is not transcribed. */
export const SPEECH_TAIL_MS = 350;

function param(name: string): string | null {
  if (typeof location === "undefined") return null;
  return new URLSearchParams(location.search).get(name);
}

const MODELS_PATH = "/models/";

function looksLikeJson(r: Response): boolean {
  // Vite's SPA fallback answers unknown paths with 200 + index.html, so status alone is not enough.
  return r.ok && !(r.headers.get("content-type") ?? "").includes("text/html");
}

let modelsBasePromise: Promise<string> | null = null;
/** Absolute base URL (ends with `/`) that `<repo>/resolve/main/<file>` is appended to. */
export function modelsBase(): Promise<string> {
  const override = param("models") ?? (import.meta.env.VITE_MODELS_BASE as string | undefined) ?? "auto";
  if (override === "hf") return Promise.resolve(HF_ORIGIN);
  if (override === "local") return Promise.resolve(`${location.origin}${MODELS_PATH}`);
  if (/^https?:\/\//.test(override)) return Promise.resolve(override.endsWith("/") ? override : `${override}/`);
  modelsBasePromise ??= fetch(`${MODELS_PATH}${ASR_REPOS.tiny}/resolve/main/config.json`, { cache: "no-store" })
    .then((r) => (looksLikeJson(r) ? `${location.origin}${MODELS_PATH}` : HF_ORIGIN))
    .catch(() => HF_ORIGIN);
  return modelsBasePromise;
}

export function isIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  // iPadOS 13+ reports as Macintosh; touch points disambiguate from a real Mac.
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

/**
 * Moonshine size. `?asr=tiny|base`. Default: base everywhere except iOS, where Safari kills tabs
 * that use too much memory (base q8 ~63 MB weights vs tiny q8 ~28 MB, plus runtime arenas).
 */
export function asrSize(): AsrSize {
  const p = param("asr");
  if (p === "tiny" || p === "base") return p;
  return isIOS() ? "tiny" : "base";
}

const PREF_KEY = "nonna.voice.engine";

/** `?voice=webspeech|models|auto` overrides and is persisted; otherwise the stored choice; default auto. */
export function enginePreference(): EnginePreference {
  const p = param("voice");
  if (p === "webspeech" || p === "models" || p === "auto") {
    savePreference(p);
    return p;
  }
  try {
    const s = localStorage.getItem(PREF_KEY);
    if (s === "webspeech" || s === "models" || s === "auto") return s;
  } catch {
    /* private mode */
  }
  return "auto";
}

export function savePreference(p: EnginePreference): void {
  try {
    localStorage.setItem(PREF_KEY, p);
  } catch {
    /* private mode: ignore */
  }
}

let npmBasePromise: Promise<string> | null = null;
/** Where `<pkg>@<version>/<path>` runtime assets come from (same-origin mirror or jsDelivr). */
export function npmBase(): Promise<string> {
  const p = param("assets");
  if (p === "cdn") return Promise.resolve(JSDELIVR_NPM);
  if (p === "local") return Promise.resolve(`${location.origin}${LOCAL_NPM}`);
  // Probe with a small file from a package we always need.
  npmBasePromise ??= fetch(`${LOCAL_NPM}onnxruntime-web@1.31.1/package.json`, { cache: "no-store" })
    .then((r) => (looksLikeJson(r) ? `${location.origin}${LOCAL_NPM}` : JSDELIVR_NPM))
    .catch(() => JSDELIVR_NPM);
  return npmBasePromise;
}

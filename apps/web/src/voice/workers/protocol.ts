/** Typed messages between the main thread and the voice workers. */

export interface LoadProgress {
  file: string;
  loaded: number;
  total: number;
  done: boolean;
}

export interface WorkerInit {
  /** e.g. `https://host/models/` or `https://huggingface.co/` */
  modelsBase: string;
  /** e.g. `https://host/voice-assets/npm/` or `https://cdn.jsdelivr.net/npm/` */
  npmBase: string;
}

// ---- ASR (Moonshine) ----
export type AsrIn =
  | ({ type: "init"; repo: string; preferWebGpu: boolean } & WorkerInit)
  | { type: "transcribe"; id: number; audio: Float32Array<ArrayBuffer> };

export type AsrOut =
  | { type: "progress"; p: LoadProgress }
  | { type: "ready"; device: string; dtype: string; loadMs: number; warmupMs: number }
  | { type: "result"; id: number; text: string; ms: number; audioSec: number }
  | { type: "error"; id?: number; message: string };

// ---- TTS (Kokoro) ----
export type TtsIn =
  | ({ type: "init"; repo: string; voice: string; preferWebGpu: boolean } & WorkerInit)
  | { type: "speak"; id: number; text: string; voice: string; speed: number }
  | { type: "cancel"; id: number };

export type TtsOut =
  | { type: "progress"; p: LoadProgress }
  | { type: "ready"; device: string; dtype: string; loadMs: number; warmupMs: number; voices: string[] }
  | { type: "audio"; id: number; index: number; text: string; samples: Float32Array<ArrayBuffer>; sampleRate: number; genMs: number }
  | { type: "done"; id: number }
  | { type: "error"; id?: number; message: string };

/** Minimal typing for a dedicated worker scope (the app tsconfig only has the DOM lib). */
export interface WorkerScope<In, Out> {
  postMessage(msg: Out, transfer?: Transferable[]): void;
  addEventListener(type: "message", fn: (ev: MessageEvent<In>) => void): void;
  fetch: typeof fetch;
}

/** Minimal WebGPU typing (not in the DOM lib). */
export interface GpuNavigator {
  gpu?: { requestAdapter(opts?: { powerPreference?: string }): Promise<object | null> };
}

export async function hasWebGpu(): Promise<boolean> {
  const gpu = (navigator as Navigator & GpuNavigator).gpu;
  if (!gpu) return false;
  try {
    return (await gpu.requestAdapter()) !== null;
  } catch {
    return false;
  }
}

/** Rewrite hard-coded Hugging Face / jsDelivr URLs inside a worker to our configured hosts. */
export function installFetchRewrite(scope: { fetch: typeof fetch }, init: WorkerInit): void {
  const original = scope.fetch.bind(scope);
  const rewrite = (url: string): string => {
    if (url.startsWith("https://huggingface.co/")) return init.modelsBase + url.slice("https://huggingface.co/".length);
    if (url.startsWith("https://cdn.jsdelivr.net/npm/")) return init.npmBase + url.slice("https://cdn.jsdelivr.net/npm/".length);
    return url;
  };
  scope.fetch = ((input: RequestInfo | URL, reqInit?: RequestInit) => {
    if (typeof input === "string") return original(rewrite(input), reqInit);
    if (input instanceof URL) return original(rewrite(input.href), reqInit);
    const r = rewrite(input.url);
    return original(r === input.url ? input : new Request(r, input), reqInit);
  }) as typeof fetch;
}

/** Repoint jsDelivr ORT wasm paths (string prefix or {mjs,wasm}) at our npm base. */
export function rebaseWasmPaths<T extends string | { mjs?: string | URL; wasm?: string | URL } | undefined>(paths: T, npmBase: string): T {
  const fix = (u: string | URL | undefined): string | undefined =>
    u === undefined ? undefined : String(u).replace("https://cdn.jsdelivr.net/npm/", npmBase);
  if (paths === undefined) return paths;
  if (typeof paths === "string") return fix(paths) as T;
  const out: { mjs?: string; wasm?: string } = {};
  const mjs = fix(paths.mjs);
  const wasm = fix(paths.wasm);
  if (mjs !== undefined) out.mjs = mjs;
  if (wasm !== undefined) out.wasm = wasm;
  return out as T;
}

/** Split text into speakable chunks. The first chunk is kept short so audio starts fast. */
export function splitForSpeech(text: string): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const sentences = clean.match(/[^.!?…]+(?:[.!?…]+["')\]]*|$)/g)?.map((s) => s.trim()).filter(Boolean) ?? [clean];
  const out: string[] = [];
  for (const s of sentences) {
    // Very long sentences: break at clause punctuation (Kokoro quality drops past ~400 chars anyway).
    if (s.length > 220) out.push(...(s.match(/[^,;:—]+[,;:—]?/g)?.map((x) => x.trim()).filter(Boolean) ?? [s]));
    else out.push(s);
  }
  // First chunk: if long, split at the first comma after ~20 chars for faster time-to-first-audio.
  const first = out[0];
  if (first && first.length > 90) {
    const idx = first.slice(20).search(/[,;:—]/);
    if (idx >= 0) {
      const cut = 20 + idx + 1;
      out.splice(0, 1, first.slice(0, cut).trim(), first.slice(cut).trim());
    }
  }
  return out.filter((s) => /[A-Za-z0-9]/.test(s));
}

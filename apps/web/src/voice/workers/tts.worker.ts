/**
 * Kokoro-82M text-to-speech in a dedicated worker (kokoro-js, which bundles its own transformers.js v3).
 *
 * Default: WASM + q8 (~92 MB). WebGPU needs the fp32 weights (~326 MB): too heavy for an iPad, so it
 * is opt-in (`?tts=webgpu`) for desktops. Speech is generated chunk by chunk (see splitForSpeech) and
 * every chunk is posted as soon as it is ready, so playback starts after the first short chunk.
 */
import { KokoroTTS, env as kokoroEnv } from "kokoro-js";
import { hasWebGpu, installFetchRewrite, rebaseWasmPaths, splitForSpeech, type TtsIn, type TtsOut, type WorkerScope } from "./protocol";

type KokoroVoice = NonNullable<Parameters<KokoroTTS["generate"]>[1]>["voice"];

const scope = self as unknown as WorkerScope<TtsIn, TtsOut>;
const post = (m: TtsOut, transfer?: Transferable[]) => scope.postMessage(m, transfer);

let tts: KokoroTTS | null = null;
let voices: string[] = [];
let cancelledUpTo = 0;
let queue: Promise<void> = Promise.resolve();

interface KokoroProgress {
  status: string;
  file?: string;
  loaded?: number;
  total?: number;
}

function onProgress(p: KokoroProgress): void {
  if (p.status === "progress" && p.file) post({ type: "progress", p: { file: p.file, loaded: p.loaded ?? 0, total: p.total ?? 0, done: false } });
  else if (p.status === "done" && p.file) post({ type: "progress", p: { file: p.file, loaded: 1, total: 1, done: true } });
}

function isVoice(v: string): v is Exclude<KokoroVoice, undefined> {
  return voices.includes(v);
}

async function init(msg: Extract<TtsIn, { type: "init" }>): Promise<void> {
  const t0 = performance.now();
  // kokoro-js hard-codes huggingface.co for voice .bin files and its transformers.js v3 defaults to
  // huggingface.co + jsDelivr; rewrite both to our hosts.
  installFetchRewrite(scope, msg);
  kokoroEnv.wasmPaths = rebaseWasmPaths(kokoroEnv.wasmPaths, msg.npmBase);
  const gpu = msg.preferWebGpu && (await hasWebGpu());
  const device = gpu ? "webgpu" : "wasm";
  const dtype = gpu ? "fp32" : "q8";
  tts = await KokoroTTS.from_pretrained(msg.repo, {
    dtype,
    device,
    progress_callback: (p) => onProgress(p as KokoroProgress),
  });
  voices = Object.keys(tts.voices);
  const loadMs = performance.now() - t0;
  const w0 = performance.now();
  // Warm-up also fetches + caches the voice style vector.
  await tts.generate("Hello.", { voice: isVoice(msg.voice) ? msg.voice : "af_heart" });
  post({ type: "ready", device, dtype, loadMs, warmupMs: performance.now() - w0, voices });
}

async function speak(msg: Extract<TtsIn, { type: "speak" }>): Promise<void> {
  if (!tts) throw new Error("TTS not loaded");
  const voice = isVoice(msg.voice) ? msg.voice : "af_heart";
  const chunks = splitForSpeech(msg.text);
  for (let index = 0; index < chunks.length; index++) {
    if (msg.id <= cancelledUpTo) break;
    const text = chunks[index] ?? "";
    const t0 = performance.now();
    const audio = await tts.generate(text, { voice, speed: msg.speed });
    if (msg.id <= cancelledUpTo) break;
    // Copy into a fresh transferable buffer (the RawAudio may be a view on a shared ORT buffer).
    const samples = new Float32Array(audio.audio);
    post({ type: "audio", id: msg.id, index, text, samples, sampleRate: audio.sampling_rate, genMs: performance.now() - t0 }, [samples.buffer]);
  }
  post({ type: "done", id: msg.id });
}

scope.addEventListener("message", (ev) => {
  const msg = ev.data;
  if (msg.type === "init") {
    init(msg).catch((err: unknown) => post({ type: "error", message: String(err instanceof Error ? err.message : err) }));
  } else if (msg.type === "cancel") {
    // Cancels this id and everything queued before it.
    cancelledUpTo = Math.max(cancelledUpTo, msg.id);
  } else {
    queue = queue
      .then(() => speak(msg))
      .catch((err: unknown) => {
        post({ type: "error", id: msg.id, message: String(err instanceof Error ? err.message : err) });
        post({ type: "done", id: msg.id });
      });
  }
});

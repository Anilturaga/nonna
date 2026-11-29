/**
 * Moonshine speech-to-text in a dedicated worker (transformers.js v4).
 * Device: WebGPU when an adapter exists, else WASM. Weights: q8 on WASM (~28 MB tiny / ~63 MB base).
 */
import { env, pipeline, type AutomaticSpeechRecognitionPipeline, type ProgressInfo } from "@huggingface/transformers";
import { hasWebGpu, installFetchRewrite, rebaseWasmPaths, type AsrIn, type AsrOut, type WorkerScope } from "./protocol";

const scope = self as unknown as WorkerScope<AsrIn, AsrOut>;
const post = (m: AsrOut, transfer?: Transferable[]) => scope.postMessage(m, transfer);

let asr: AutomaticSpeechRecognitionPipeline | null = null;
let queue: Promise<void> = Promise.resolve();

function onProgress(p: ProgressInfo): void {
  if (p.status === "progress") post({ type: "progress", p: { file: p.file, loaded: p.loaded, total: p.total, done: false } });
  else if (p.status === "done") post({ type: "progress", p: { file: p.file, loaded: 1, total: 1, done: true } });
}

async function init(msg: Extract<AsrIn, { type: "init" }>): Promise<void> {
  const t0 = performance.now();
  installFetchRewrite(scope, msg);
  env.remoteHost = msg.modelsBase;
  env.remotePathTemplate = "{model}/resolve/{revision}/";
  env.allowLocalModels = false;
  const onnx = env.backends.onnx;
  const paths = onnx.wasm ? rebaseWasmPaths(onnx.wasm.wasmPaths, msg.npmBase) : undefined;
  if (onnx.wasm && paths !== undefined) onnx.wasm.wasmPaths = paths;

  const gpu = msg.preferWebGpu && (await hasWebGpu());
  const device = gpu ? "webgpu" : "wasm";
  // WebGPU: fp32 encoder is fast and accurate; q4 decoder keeps memory down. WASM: q8 everywhere.
  const dtype = gpu ? ({ encoder_model: "fp32", decoder_model_merged: "q4" } as const) : ("q8" as const);
  asr = (await pipeline("automatic-speech-recognition", msg.repo, {
    device,
    dtype,
    progress_callback: onProgress,
  })) as AutomaticSpeechRecognitionPipeline;
  const loadMs = performance.now() - t0;
  // Warm-up: first run compiles kernels / allocates arenas; do it now, not on the user's first sentence.
  const w0 = performance.now();
  await asr(new Float32Array(16000));
  post({ type: "ready", device, dtype: typeof dtype === "string" ? dtype : "fp32+q4", loadMs, warmupMs: performance.now() - w0 });
}

async function transcribe(id: number, audio: Float32Array<ArrayBuffer>): Promise<void> {
  if (!asr) throw new Error("ASR not loaded");
  const t0 = performance.now();
  const out = await asr(audio);
  const text = (Array.isArray(out) ? out.map((o) => o.text).join(" ") : out.text).trim();
  post({ type: "result", id, text, ms: performance.now() - t0, audioSec: audio.length / 16000 });
}

scope.addEventListener("message", (ev) => {
  const msg = ev.data;
  if (msg.type === "init") {
    init(msg).catch((err: unknown) => post({ type: "error", message: String(err instanceof Error ? err.message : err) }));
  } else {
    // Serialize: one inference at a time (transformers.js chains sessions anyway).
    queue = queue
      .then(() => transcribe(msg.id, msg.audio))
      .catch((err: unknown) => post({ type: "error", id: msg.id, message: String(err instanceof Error ? err.message : err) }));
  }
});

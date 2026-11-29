/**
 * Models engine: Silero VAD (main thread, tiny) -> Moonshine ASR (worker) and Kokoro TTS (worker),
 * playback through the shared Web Audio context.
 *
 * Safari/iOS notes:
 * - The VAD runs on the shared AudioContext (iOS caps live contexts). getUserMedia asks for
 *   echoCancellation, which on iOS also covers our Web Audio output, and we additionally drop VAD
 *   segments that overlap Nonna's speech (+ SPEECH_TAIL_MS).
 * - stopListening() stops the mic tracks, so the iOS recording indicator goes away.
 * - ORT on the main thread runs single-threaded: no crossOriginIsolation is needed (SharedArrayBuffer
 *   would require COOP/COEP headers, which also break cross-origin fetches on iOS).
 */
import { MicVAD } from "@ricky0123/vad-web";
import { BackendEmitter, type Backend } from "./backend";
import { getAudioContext, PcmPlayer, rms, unlockAudio } from "./audio";
import {
  ASR_REPOS,
  asrPreferWebGpu,
  asrSize,
  DEFAULT_TTS_VOICE,
  modelsBase,
  npmBase,
  TTS_REPO,
  ttsPreferWebGpu,
  ttsEnabled,
  VAD_WEB_VERSION,
  DEFAULT_TTS_SPEED,
} from "./config";
import type { AsrIn, AsrOut, LoadProgress, TtsIn, TtsOut } from "./workers/protocol";
import type { SpeakOptions, VoiceStatus } from "./types";

export interface ModelsInfo {
  asr?: { repo: string; device: string; dtype: string; loadMs: number; warmupMs: number };
  tts?: { repo: string; device: string; dtype: string; loadMs: number; warmupMs: number; voices: string[] };
  vad?: { loadMs: number };
  /** Bytes per file downloaded (or read from cache) during load. */
  files: Record<string, number>;
  modelsBase?: string;
  npmBase?: string;
  /** Last measurements (ms). */
  lastAsr?: { ms: number; audioSec: number; endToTextMs: number };
  lastTts?: { firstChunkMs: number; genMs: number; chars: number };
}

function waitFor<T extends { type: string }, K extends T["type"]>(
  w: Worker,
  type: K,
  onOther: (m: T) => void,
): Promise<Extract<T, { type: K }>> {
  return new Promise((resolve, reject) => {
    const fn = (ev: MessageEvent<T>) => {
      const m = ev.data;
      if (m.type === type) {
        w.removeEventListener("message", fn);
        resolve(m as Extract<T, { type: K }>);
      } else if (m.type === "error") {
        w.removeEventListener("message", fn);
        reject(new Error((m as T & { message: string }).message));
      } else onOther(m);
    };
    w.addEventListener("message", fn);
    w.addEventListener("error", (e) => reject(new Error(e.message || "worker failed to start")), { once: true });
  });
}

export class ModelsBackend implements Backend {
  readonly kind = "models" as const;
  private em = new BackendEmitter();
  private asr: Worker | null = null;
  private tts: Worker | null = null;
  private vad: MicVAD | null = null;
  private player = new PcmPlayer((v) => this.em.emit("outLevel", { rms: v }));
  private progress = new Map<string, LoadProgress>();
  private loading: Promise<void> | null = null;
  private listening = false;

  private asrSeq = 0;
  private asrPending = new Map<number, number>();
  private gated = false;
  private segmentGated = false;

  private ttsSeq = 0;
  /** Resolves with `true` when cancelled. */
  private ttsWaiters = new Map<number, (cancelled: boolean) => void>();
  private ttsStart = new Map<number, number>();
  private activeSpeaks = 0;
  private speakingNow = false;

  readonly info: ModelsInfo = { files: {} };
  status: VoiceStatus = { engine: "models", phase: "idle", progress: 0, detail: "" };

  on: Backend["on"] = (e, fn) => this.em.on(e, fn);

  private setStatus(s: Partial<VoiceStatus>): void {
    this.status = { ...this.status, ...s };
    this.em.emit("status", this.status);
  }

  private onProgress(worker: string, p: LoadProgress): void {
    const key = `${worker}:${p.file}`;
    // "done" carries no size: keep the last total we saw (0 when served straight from cache).
    if (p.done) this.info.files[key] = this.progress.get(key)?.total ?? 0;
    this.progress.set(key, p);
    let loaded = 0;
    let total = 0;
    for (const v of this.progress.values()) {
      if (v.done) continue;
      loaded += v.loaded;
      total += v.total;
    }
    // Done files count as complete at whatever size we last saw.
    for (const [k, v] of this.progress) if (v.done) {
      const size = this.info.files[k] ?? 0;
      loaded += size;
      total += size;
    }
    // Byte progress can't know about files that haven't started yet: cap below 1 until "ready".
    this.setStatus({ progress: total > 0 ? Math.min(0.97, loaded / total) : 0, detail: `loading ${p.file}` });
  }

  load(): Promise<void> {
    this.loading ??= this.doLoad().catch((err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      this.setStatus({ phase: "error", detail: message });
      this.dispose();
      this.loading = null;
      throw err instanceof Error ? err : new Error(message);
    });
    return this.loading;
  }

  private async doLoad(): Promise<void> {
    this.setStatus({ phase: "loading", progress: 0, detail: "resolving model host" });
    const [mBase, nBase] = await Promise.all([modelsBase(), npmBase()]);
    this.info.modelsBase = mBase;
    this.info.npmBase = nBase;
    const init = { modelsBase: mBase, npmBase: nBase };

    const asrRepo = ASR_REPOS[asrSize()];
    const asr = new Worker(new URL("./workers/asr.worker.ts", import.meta.url), { type: "module", name: "nonna-asr" });
    // the voice is off unless asked for (?tts=on): no Kokoro download at all
    const tts = ttsEnabled() ? new Worker(new URL("./workers/tts.worker.ts", import.meta.url), { type: "module", name: "nonna-tts" }) : null;
    this.asr = asr;
    this.tts = tts;
    const asrReady = waitFor<AsrOut, "ready">(asr, "ready", (m) => {
      if (m.type === "progress") this.onProgress("asr", m.p);
    });
    const ttsReady = tts
      ? waitFor<TtsOut, "ready">(tts, "ready", (m) => {
          if (m.type === "progress") this.onProgress("tts", m.p);
        })
      : Promise.resolve({ type: "ready", device: "off", dtype: "-", loadMs: 0, warmupMs: 0, voices: [] } as unknown as Extract<TtsOut, { type: "ready" }>);
    asr.postMessage({ type: "init", repo: asrRepo, preferWebGpu: asrPreferWebGpu(), ...init } satisfies AsrIn);
    tts?.postMessage({ type: "init", repo: TTS_REPO, voice: DEFAULT_TTS_VOICE, preferWebGpu: ttsPreferWebGpu(), ...init } satisfies TtsIn);

    const vadReady = this.loadVad(nBase);
    const [a, t] = await Promise.all([asrReady, ttsReady, vadReady]);
    this.info.asr = { repo: asrRepo, device: a.device, dtype: a.dtype, loadMs: a.loadMs, warmupMs: a.warmupMs };
    this.info.tts = { repo: TTS_REPO, device: t.device, dtype: t.dtype, loadMs: t.loadMs, warmupMs: t.warmupMs, voices: t.voices };

    asr.addEventListener("message", (ev: MessageEvent<AsrOut>) => this.onAsr(ev.data));
    tts?.addEventListener("message", (ev: MessageEvent<TtsOut>) => this.onTts(ev.data));
    this.setStatus({
      phase: "ready",
      progress: 1,
      detail: `Moonshine ${asrRepo.includes("tiny") ? "tiny" : "base"} (${a.device} ${a.dtype}) + Kokoro (${t.device} ${t.dtype})`,
    });
  }

  private async loadVad(nBase: string): Promise<void> {
    const t0 = performance.now();
    const base = `${nBase}@ricky0123/vad-web@${VAD_WEB_VERSION}/dist/`;
    this.vad = await MicVAD.new({
      model: "v5",
      startOnLoad: false,
      audioContext: getAudioContext(),
      baseAssetPath: base,
      onnxWASMBasePath: base,
      ortConfig: (ort) => {
        ort.env.logLevel = "error";
        // Single thread: no SharedArrayBuffer needed; Silero is ~1 ms/frame anyway.
        ort.env.wasm.numThreads = 1;
        ort.env.wasm.wasmPaths = `${nBase}onnxruntime-web@${ort.env.versions.web ?? "1.31.1"}/dist/`;
      },
      // Snappier end-of-turn than the defaults (1400 ms), but tolerant of a cook pausing mid-thought.
      positiveSpeechThreshold: 0.5,
      negativeSpeechThreshold: 0.35,
      redemptionMs: 700,
      preSpeechPadMs: 300,
      minSpeechMs: 250,
      submitUserSpeechOnPause: false,
      getStream: () =>
        navigator.mediaDevices.getUserMedia({
          audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        }),
      resumeStream: () =>
        navigator.mediaDevices.getUserMedia({
          audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        }),
      onFrameProcessed: (_p, frame) => {
        this.em.emit("micLevel", { rms: Math.min(1, rms(frame) * 6) });
      },
      onSpeechStart: () => {
        this.segmentGated = this.gated;
      },
      onSpeechEnd: (audio) => this.onSegment(audio),
    });
    this.info.vad = { loadMs: performance.now() - t0 };
  }

  private onSegment(audio: Float32Array): void {
    const drop = this.gated || this.segmentGated;
    this.segmentGated = false;
    if (drop || !this.asr) return;
    const id = ++this.asrSeq;
    this.asrPending.set(id, performance.now());
    const copy = new Float32Array(audio);
    this.asr.postMessage({ type: "transcribe", id, audio: copy } satisfies AsrIn, [copy.buffer]);
  }

  private onAsr(m: AsrOut): void {
    if (m.type === "result") {
      const t0 = this.asrPending.get(m.id) ?? performance.now();
      this.asrPending.delete(m.id);
      const endToTextMs = performance.now() - t0;
      this.info.lastAsr = { ms: m.ms, audioSec: m.audioSec, endToTextMs };
      // Moonshine hallucinates short filler on noise; drop empty / punctuation-only results.
      if (/[A-Za-z0-9]/.test(m.text)) this.em.emit("heard", { text: m.text, final: true, latencyMs: endToTextMs });
    } else if (m.type === "error") {
      this.em.emit("error", { message: `ASR: ${m.message}` });
    }
  }

  /** Transcribe arbitrary 16 kHz audio (VoiceLab / tests). Goes through the same path as the mic. */
  feedAudio(audio16k: Float32Array): void {
    this.onSegment(audio16k);
  }

  private onTts(m: TtsOut): void {
    if (m.type === "audio") {
      if (!this.ttsWaiters.has(m.id)) return; // cancelled
      if (m.index === 0) {
        const start = this.ttsStart.get(m.id) ?? performance.now();
        this.info.lastTts = { firstChunkMs: performance.now() - start, genMs: m.genMs, chars: m.text.length };
      }
      this.setSpeaking(true);
      this.player.enqueue(m.samples, m.sampleRate);
    } else if (m.type === "done") {
      const w = this.ttsWaiters.get(m.id);
      this.ttsWaiters.delete(m.id);
      this.ttsStart.delete(m.id);
      w?.(false);
    } else if (m.type === "error") {
      this.em.emit("error", { message: `TTS: ${m.message}` });
    }
  }

  async unlock(): Promise<void> {
    await unlockAudio();
  }

  async startListening(): Promise<void> {
    if (!this.vad) throw new Error("models not loaded");
    if (this.listening) return;
    this.listening = true;
    await this.vad.start();
  }

  async stopListening(): Promise<void> {
    if (!this.vad || !this.listening) return;
    this.listening = false;
    await this.vad.pause();
    this.em.emit("micLevel", { rms: 0 });
  }

  setGated(on: boolean): void {
    this.gated = on;
  }

  async speak(text: string, opts: SpeakOptions): Promise<void> {
    if (!this.tts) throw new Error("models not loaded");
    const id = ++this.ttsSeq;
    this.activeSpeaks++;
    try {
      const cancelled = await new Promise<boolean>((resolve) => {
        this.ttsWaiters.set(id, resolve);
        this.ttsStart.set(id, performance.now());
        this.tts?.postMessage({
          type: "speak",
          id,
          text,
          voice: opts.voice ?? DEFAULT_TTS_VOICE,
          speed: opts.speed ?? DEFAULT_TTS_SPEED,
        } satisfies TtsIn);
      });
      if (!cancelled) await this.player.drained();
    } finally {
      this.activeSpeaks = Math.max(0, this.activeSpeaks - 1);
      if (this.activeSpeaks === 0) this.setSpeaking(false);
    }
  }

  cancelSpeech(): void {
    this.tts?.postMessage({ type: "cancel", id: this.ttsSeq } satisfies TtsIn);
    const waiters = [...this.ttsWaiters.values()];
    this.ttsWaiters.clear();
    this.ttsStart.clear();
    this.player.stop();
    waiters.forEach((w) => w(true));
  }

  private setSpeaking(on: boolean): void {
    if (this.speakingNow === on) return;
    this.speakingNow = on;
    this.em.emit("speaking", { on });
  }

  dispose(): void {
    this.cancelSpeech();
    this.asr?.terminate();
    this.tts?.terminate();
    this.asr = this.tts = null;
    const vad = this.vad;
    this.vad = null;
    // destroy() throws if the mic was never started; nothing to release in that case.
    if (vad) vad.destroy().catch(() => undefined);
    this.listening = false;
  }
}

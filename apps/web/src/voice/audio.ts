import { TTS_PLAYBACK_RATE } from "./config";
/**
 * One shared AudioContext for mic (VAD) and playback (Kokoro).
 *
 * Safari/iOS notes:
 * - An AudioContext starts "suspended" and can only be resumed inside a user gesture -> `unlockAudio()`
 *   must be called from a tap. We also play a 1-sample silent buffer, which is what actually flips
 *   iOS out of the muted state on some versions.
 * - iOS suspends (state "interrupted") the context when the tab is backgrounded, the screen locks,
 *   or a phone/FaceTime call arrives. We try to resume on visibilitychange/focus/pageshow; if that
 *   fails, the next tap's unlock() fixes it.
 * - We use a single context: iOS caps the number of live AudioContexts and each one costs memory.
 */

type WebkitWindow = Window & { webkitAudioContext?: typeof AudioContext };

let ctx: AudioContext | null = null;
let lifecycleHooked = false;

export function getAudioContext(): AudioContext {
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as WebkitWindow).webkitAudioContext;
    if (!Ctor) throw new Error("Web Audio is not supported in this browser");
    // `latencyHint: "interactive"` keeps the VAD worklet quantum small; let the device pick the rate
    // (forcing 16 kHz breaks MediaStreamSource on Safari, which requires matching the hardware rate).
    ctx = new Ctor({ latencyHint: "interactive" });
    hookLifecycle();
  }
  return ctx;
}

export function isAudioUnlocked(): boolean {
  return ctx?.state === "running";
}

function hookLifecycle(): void {
  if (lifecycleHooked) return;
  lifecycleHooked = true;
  const tryResume = () => {
    if (ctx && ctx.state !== "running" && document.visibilityState === "visible") {
      ctx.resume().catch(() => {
        /* needs a gesture; next unlock() will do it */
      });
    }
  };
  document.addEventListener("visibilitychange", tryResume);
  window.addEventListener("focus", tryResume);
  window.addEventListener("pageshow", tryResume);
  // Any touch is a gesture: cheap way to self-heal after an iOS interruption.
  window.addEventListener("touchend", tryResume, { passive: true });
  window.addEventListener("pointerup", tryResume, { passive: true });
}

/** Must be called synchronously-ish from a user gesture handler. */
export async function unlockAudio(): Promise<void> {
  const c = getAudioContext();
  // Play silence first (synchronously, still inside the gesture), then await resume.
  const buf = c.createBuffer(1, 1, c.sampleRate);
  const src = c.createBufferSource();
  src.buffer = buf;
  src.connect(c.destination);
  src.start(0);
  if (c.state !== "running") await c.resume();
}

/**
 * Sequential PCM player: queue Float32 chunks (any sample rate) and they play back-to-back with
 * no gaps. Reports output RMS for the waveform.
 */
export class PcmPlayer {
  private nextTime = 0;
  private sources = new Set<AudioBufferSourceNode>();
  private analyser: AnalyserNode | null = null;
  private levelRaf = 0;
  private drainWaiters: (() => void)[] = [];

  constructor(private readonly onLevel: (rms: number) => void) {}

  private out(): AnalyserNode {
    const c = getAudioContext();
    if (!this.analyser) {
      this.analyser = c.createAnalyser();
      this.analyser.fftSize = 512;
      this.analyser.connect(c.destination);
    }
    return this.analyser;
  }

  get playing(): boolean {
    return this.sources.size > 0;
  }

  enqueue(samples: Float32Array<ArrayBuffer>, sampleRate: number): void {
    const c = getAudioContext();
    const buf = c.createBuffer(1, samples.length, sampleRate);
    buf.copyToChannel(samples, 0);
    const src = c.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = TTS_PLAYBACK_RATE;
    src.connect(this.out());
    // Small lead so the first chunk is not clipped if the context clock just started.
    const start = Math.max(c.currentTime + 0.03, this.nextTime);
    src.start(start);
    this.nextTime = start + buf.duration / TTS_PLAYBACK_RATE;
    this.sources.add(src);
    src.onended = () => {
      this.sources.delete(src);
      if (this.sources.size === 0) this.resolveDrain();
    };
    this.startLevel();
  }

  /** Resolves when everything queued so far has finished playing. */
  drained(): Promise<void> {
    if (this.sources.size === 0) return Promise.resolve();
    return new Promise((r) => this.drainWaiters.push(r));
  }

  stop(): void {
    for (const s of this.sources) {
      s.onended = null;
      try {
        s.stop();
      } catch {
        /* already stopped */
      }
    }
    this.sources.clear();
    this.nextTime = 0;
    this.resolveDrain();
  }

  private resolveDrain(): void {
    const w = this.drainWaiters;
    this.drainWaiters = [];
    w.forEach((r) => r());
    cancelAnimationFrame(this.levelRaf);
    this.levelRaf = 0;
    this.onLevel(0);
  }

  private startLevel(): void {
    if (this.levelRaf) return;
    const a = this.out();
    const data = new Float32Array(a.fftSize);
    const tick = () => {
      a.getFloatTimeDomainData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) sum += (data[i] ?? 0) ** 2;
      this.onLevel(Math.min(1, Math.sqrt(sum / data.length) * 4));
      this.levelRaf = requestAnimationFrame(tick);
    };
    this.levelRaf = requestAnimationFrame(tick);
  }
}

export function rms(frame: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < frame.length; i++) sum += (frame[i] ?? 0) ** 2;
  return Math.sqrt(sum / Math.max(1, frame.length));
}

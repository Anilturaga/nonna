/**
 * Fallback engine: browser speech recognition + speechSynthesis. Usable instantly (no downloads).
 *
 * Safari/iOS notes:
 * - Safari exposes `webkitSpeechRecognition` (iOS 14.5+). In continuous mode it still ends on its own
 *   after silence/~1 min, so we restart on `end` (with backoff if it keeps failing). Restarting from a
 *   non-gesture context works once the page has had one gesture-initiated start + mic permission.
 * - On iOS the recogniser hears Nonna through the speaker. We don't stop it (a restart outside a
 *   gesture can fail); instead results produced while she talks are ignored by index.
 * - speechSynthesis on iOS is silent until one `speak()` happens inside a user gesture -> `unlock()`
 *   speaks an empty utterance. Long utterances can stall (Chrome stops ~15 s in, Safari sometimes
 *   never fires `end`), so we speak sentence by sentence with a watchdog per sentence.
 */
import { BackendEmitter, type Backend } from "./backend";
import { splitForSpeech } from "./workers/protocol";
import type { SpeakOptions, VoiceStatus } from "./types";

// Minimal typings: the Web Speech recognition API is not in TS's DOM lib.
interface SRAlternative {
  transcript: string;
}
interface SRResult {
  readonly isFinal: boolean;
  readonly length: number;
  [i: number]: SRAlternative | undefined;
}
interface SRResultList {
  readonly length: number;
  [i: number]: SRResult | undefined;
}
interface SREvent extends Event {
  readonly resultIndex: number;
  readonly results: SRResultList;
}
interface SRErrorEvent extends Event {
  readonly error: string;
}
interface SpeechRecognitionLike extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((ev: SREvent) => void) | null;
  onerror: ((ev: SRErrorEvent) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
  onspeechstart: (() => void) | null;
}
type SRCtor = new () => SpeechRecognitionLike;
type SRWindow = Window & { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor };

function recognitionCtor(): SRCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as SRWindow;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** Warm, mature female voices, best first. Martha/Moira/Serena are Apple's; the rest are fallbacks. */
const VOICE_PREFS = [
  "Martha",
  "Moira",
  "Serena",
  "Kate",
  "Stephanie",
  "Karen",
  "Tessa",
  "Samantha",
  "Google UK English Female",
  "Microsoft Libby",
  "Microsoft Sonia",
  "Microsoft Aria",
  "Google US English",
];

/** never a man's voice (or a novelty one) for Nonna */
const NOT_NONNA = /\bmale\b|daniel|albert|fred|ralph|bruce|junior|aaron|arthur|gordon|rishi|\balex\b|\btom\b|oliver|thomas|eddy|reed|rocko|grandpa|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|david|mark|george|james|guy|ryan|eric|christopher|roger|steffan|brian|william|liam/i;

export function pickWarmVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const en = voices.filter((v) => v.lang.toLowerCase().startsWith("en") && (!NOT_NONNA.test(v.name) || /female/i.test(v.name)));
  for (const name of VOICE_PREFS) {
    const matches = en.filter((v) => v.name.startsWith(name));
    // Prefer Premium/Enhanced downloads when the user has them.
    const best = matches.find((v) => /premium|enhanced/i.test(v.name)) ?? matches[0];
    if (best) return best;
  }
  return en.find((v) => v.localService) ?? en[0] ?? null;
}

export class WebSpeechBackend implements Backend {
  readonly kind = "webspeech" as const;
  private em = new BackendEmitter();
  private rec: SpeechRecognitionLike | null = null;
  private want = false;
  private running = false;
  private restartDelay = 250;
  private restartTimer = 0;
  private ignoreBelow = 0;
  private gated = false;
  private lastResultCount = 0;
  private voice: SpeechSynthesisVoice | null = null;
  private speakGen = 0;
  private speakingNow = false;
  private levelRaf = 0;
  private micDecay = 0;
  private micRaf = 0;
  status: VoiceStatus = { engine: "webspeech", phase: "idle", progress: 0, detail: "" };

  on: Backend["on"] = (e, fn) => this.em.on(e, fn);

  private setStatus(s: Partial<VoiceStatus>): void {
    this.status = { ...this.status, ...s };
    this.em.emit("status", this.status);
  }

  async load(): Promise<void> {
    const hasRec = !!recognitionCtor();
    const hasTts = typeof speechSynthesis !== "undefined";
    if (hasTts) {
      this.voice = pickWarmVoice(speechSynthesis.getVoices());
      // Voices load async in Chrome/Safari.
      speechSynthesis.addEventListener("voiceschanged", () => {
        this.voice = pickWarmVoice(speechSynthesis.getVoices()) ?? this.voice;
      });
    }
    if (!hasRec && !hasTts) {
      this.setStatus({ phase: "error", detail: "Web Speech not supported in this browser" });
      throw new Error("Web Speech not supported");
    }
    this.setStatus({
      phase: "ready",
      progress: 1,
      detail: hasRec ? (hasTts ? "recognition + synthesis" : "recognition only") : "synthesis only (no recognition)",
    });
  }

  async unlock(): Promise<void> {
    if (typeof speechSynthesis !== "undefined") {
      // iOS: the first speak() must happen inside a gesture or synthesis stays muted for the page.
      const u = new SpeechSynthesisUtterance(" ");
      u.volume = 0;
      speechSynthesis.speak(u);
    }
    // Starting recognition inside the gesture gets the permission prompt + a "trusted" first start.
    if (this.want && !this.running) this.startRec();
  }

  async startListening(): Promise<void> {
    this.want = true;
    if (!this.running) this.startRec();
  }

  async stopListening(): Promise<void> {
    this.want = false;
    clearTimeout(this.restartTimer);
    const rec = this.rec;
    if (!rec || !this.running) return;
    await new Promise<void>((resolve) => {
      const t = setTimeout(resolve, 1500);
      rec.addEventListener("end", () => {
        clearTimeout(t);
        resolve();
      }, { once: true });
      rec.abort();
    });
  }

  private startRec(): void {
    const Ctor = recognitionCtor();
    if (!Ctor) {
      this.em.emit("error", { message: "Speech recognition not supported in this browser" });
      return;
    }
    if (!this.rec) {
      const rec = new Ctor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = "en-US";
      rec.maxAlternatives = 1;
      rec.onstart = () => {
        this.running = true;
        this.ignoreBelow = 0;
        this.lastResultCount = 0;
      };
      rec.onresult = (ev) => this.onResult(ev);
      rec.onspeechstart = () => this.pulseMic(0.6);
      rec.onerror = (ev) => {
        if (ev.error === "no-speech" || ev.error === "aborted") return;
        if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
          this.want = false;
          this.em.emit("error", { message: `Microphone/speech permission denied (${ev.error})` });
          return;
        }
        this.restartDelay = Math.min(this.restartDelay * 2, 5000);
        this.em.emit("error", { message: `Speech recognition error: ${ev.error}` });
      };
      rec.onend = () => {
        this.running = false;
        if (!this.want) return;
        this.restartTimer = window.setTimeout(() => {
          if (this.want && !this.running) this.startRec();
        }, this.restartDelay);
      };
      this.rec = rec;
    }
    try {
      this.rec.start();
      this.running = true;
    } catch {
      // "already started": fine.
    }
  }

  private onResult(ev: SREvent): void {
    this.restartDelay = 250;
    this.lastResultCount = ev.results.length;
    if (this.gated) {
      this.ignoreBelow = ev.results.length;
      return;
    }
    for (let i = Math.max(ev.resultIndex, this.ignoreBelow); i < ev.results.length; i++) {
      const r = ev.results[i];
      const text = r?.[0]?.transcript.trim() ?? "";
      if (!r || !text) continue;
      this.pulseMic(r.isFinal ? 0.3 : 0.5);
      this.em.emit("heard", { text, final: r.isFinal });
    }
  }

  /** While Nonna talks (and a short tail after), drop everything the recogniser hears. */
  setGated(on: boolean): void {
    this.gated = on;
    if (!on) this.ignoreBelow = Math.max(this.ignoreBelow, this.lastResultCount);
  }

  // Web Speech gives us no audio; fake a gentle mic level so the waveform still reacts.
  private pulseMic(v: number): void {
    this.micDecay = Math.max(this.micDecay, v);
    if (this.micRaf) return;
    const tick = () => {
      this.micDecay *= 0.9;
      this.em.emit("micLevel", { rms: this.micDecay });
      if (this.micDecay > 0.01) this.micRaf = requestAnimationFrame(tick);
      else {
        this.micRaf = 0;
        this.em.emit("micLevel", { rms: 0 });
      }
    };
    this.micRaf = requestAnimationFrame(tick);
  }

  async speak(text: string, opts: SpeakOptions): Promise<void> {
    if (typeof speechSynthesis === "undefined") return;
    const gen = this.speakGen;
    const chunks = splitForSpeech(text);
    if (chunks.length === 0) return;
    this.setSpeaking(true);
    try {
      for (const chunk of chunks) {
        if (gen !== this.speakGen) return;
        await this.speakOne(chunk, opts);
      }
    } finally {
      if (gen === this.speakGen) this.setSpeaking(false);
    }
  }

  private speakOne(text: string, opts: SpeakOptions): Promise<void> {
    return new Promise<void>((resolve) => {
      const u = new SpeechSynthesisUtterance(text);
      if (this.voice) {
        u.voice = this.voice;
        u.lang = this.voice.lang;
      }
      u.rate = (opts.speed ?? 0.95) * 0.95;
      u.pitch = 0.9;
      // Watchdog: Safari sometimes never fires `end`. ~70 ms/char is slow speech; add slack.
      const watchdog = setTimeout(done, 2500 + text.length * 90);
      function done() {
        clearTimeout(watchdog);
        resolve();
      }
      u.onend = done;
      u.onerror = done;
      speechSynthesis.speak(u);
    });
  }

  cancelSpeech(): void {
    this.speakGen++;
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    this.setSpeaking(false);
  }

  private setSpeaking(on: boolean): void {
    if (this.speakingNow === on) return;
    this.speakingNow = on;
    this.em.emit("speaking", { on });
    cancelAnimationFrame(this.levelRaf);
    if (on) {
      // No access to synthesis audio: a soft synthetic envelope for the waveform.
      const t0 = performance.now();
      const tick = (t: number) => {
        const x = (t - t0) / 1000;
        const v = 0.25 + 0.2 * Math.abs(Math.sin(x * 7.3)) * (0.6 + 0.4 * Math.sin(x * 2.1));
        this.em.emit("outLevel", { rms: v });
        this.levelRaf = requestAnimationFrame(tick);
      };
      this.levelRaf = requestAnimationFrame(tick);
    } else {
      this.em.emit("outLevel", { rms: 0 });
    }
  }

  dispose(): void {
    void this.stopListening();
    this.cancelSpeech();
    this.rec = null;
  }
}

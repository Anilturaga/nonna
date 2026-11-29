/**
 * The public voice engine. Owns both backends and adds what is common to them:
 * - engine selection: start on Web Speech (instant), load the models in the background, hot-swap
 *   when they are ready (never mid-sentence), stay on Web Speech if they fail;
 * - wake word ("Nonna", fuzzy) opens conversation (= recording) until the app closes it (send phrase / tap);
 * - echo gating: the mic is ignored while she talks and for SPEECH_TAIL_MS afterwards.
 */
import type { Backend, BackendEvents } from "./backend";
import { getAudioContext, unlockAudio } from "./audio";
import { enginePreference, savePreference, SPEECH_TAIL_MS } from "./config";
import { VoiceEmitter } from "./emitter";
import { ModelsBackend } from "./models";
import type { EngineKind, EnginePreference, SpeakOptions, VoiceEngine, VoiceEventName, VoiceListener, VoiceSnapshot, VoiceStatus } from "./types";
import { matchWake } from "./wake";
import { WebSpeechBackend } from "./webspeech";

export class VoiceController implements VoiceEngine {
  private em = new VoiceEmitter();
  private subs = new Set<() => void>();
  readonly webspeech = new WebSpeechBackend();
  models: ModelsBackend | null = null;
  private active: Backend;
  private preference: EnginePreference;
  private listening = false;
  private speaking = false;
  private conversation = false;
  private unlocked = false;
  private gateTimer = 0;
  private wokeThisUtterance = false;
  private swapPending = false;
  private hiddenAt = 0;
  private snapshot: VoiceSnapshot;

  constructor() {
    this.preference = enginePreference();
    this.active = this.webspeech;
    this.wire(this.webspeech);
    this.snapshot = this.buildSnapshot();
    void this.webspeech.load().catch(() => {
      /* status already reports the error */
    });
    if (this.preference !== "webspeech") this.loadModels();
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", this.onVisibility);
  }

  // ---------- public API ----------

  on<K extends VoiceEventName>(event: K, fn: VoiceListener<K>): () => void {
    return this.em.on(event, fn);
  }

  subscribe(fn: () => void): () => void {
    this.subs.add(fn);
    return () => {
      this.subs.delete(fn);
    };
  }

  getSnapshot(): VoiceSnapshot {
    return this.snapshot;
  }

  async unlock(): Promise<void> {
    // Everything here must start synchronously inside the gesture (iOS), so no awaits before them.
    const audio = unlockAudio();
    const ws = this.webspeech.unlock();
    try {
      await Promise.all([audio, ws]);
      this.unlocked = getAudioContext().state === "running";
    } catch (err) {
      this.em.emit("error", { message: `unlock failed: ${String(err)}` });
    }
    this.changed();
  }

  async start(): Promise<void> {
    if (this.listening) return;
    this.listening = true;
    this.em.emit("listening", { on: true });
    this.changed();
    try {
      await this.active.startListening();
    } catch (err) {
      this.em.emit("error", { message: `start failed: ${String(err)}`, engine: this.active.kind });
      if (this.active !== this.webspeech) await this.switchTo(this.webspeech);
    }
  }

  stop(): void {
    if (!this.listening) return;
    this.listening = false;
    void this.active.stopListening();
    this.em.emit("listening", { on: false });
    this.setConversation(false);
    this.changed();
  }

  speak(text: string, opts: SpeakOptions = {}): Promise<void> {
    return this.active.speak(text, opts).catch((err: unknown) => {
      this.em.emit("error", { message: `speak failed: ${String(err)}`, engine: this.active.kind });
    });
  }

  cancelSpeech(): void {
    this.webspeech.cancelSpeech();
    this.models?.cancelSpeech();
  }

  setConversation(on: boolean): void {
    // conversation = "recording": opened by the wake word (or the mic button), closed by the app when the user
    // pauses (the app times the silence) or taps the mic.
    if (this.conversation === on) return;
    this.conversation = on;
    this.em.emit("conversation", { on });
    this.changed();
  }

  injectTranscript(text: string, final = true): void {
    this.onHeard(this.active, { text, final });
  }

  setPreference(p: EnginePreference): void {
    this.preference = p;
    savePreference(p);
    if (p === "webspeech") void this.switchTo(this.webspeech);
    else if (this.models?.status.phase === "ready") this.requestSwap();
    else this.loadModels();
    this.changed();
  }

  /** Dev/testing: transcribe raw 16 kHz audio through the models path. */
  feedAudio(audio16k: Float32Array): void {
    this.models?.feedAudio(audio16k);
  }

  // ---------- internals ----------

  private loadModels(): void {
    if (!this.models) {
      this.models = new ModelsBackend();
      this.wire(this.models);
    }
    this.models
      .load()
      .then(() => this.requestSwap())
      .catch((err: unknown) => {
        // Stay on Web Speech. The models backend disposed itself; a later setPreference retries.
        this.em.emit("error", { message: `models failed to load: ${String(err)}`, engine: "models" });
      });
  }

  private requestSwap(): void {
    if (!this.models || this.preference === "webspeech" || this.active === this.models) return;
    if (this.speaking) {
      // Never cut her off mid-sentence; swap once she is done.
      this.swapPending = true;
      return;
    }
    void this.switchTo(this.models);
  }

  private async switchTo(next: Backend): Promise<void> {
    if (next === this.active) return;
    const prev = this.active;
    this.swapPending = false;
    prev.cancelSpeech();
    if (this.listening) {
      // Release the mic first: iOS gives the audio input to one consumer at a time.
      await prev.stopListening();
      try {
        await next.startListening();
      } catch (err) {
        this.em.emit("error", { message: `could not start ${next.kind}: ${String(err)}`, engine: next.kind });
        await prev.startListening().catch(() => undefined);
        return;
      }
    }
    this.active = next;
    this.em.emit("active", { engine: next.kind });
    this.changed();
  }

  private wire(b: Backend): void {
    b.on("heard", (p) => this.onHeard(b, p));
    b.on("micLevel", ({ rms }) => {
      if (b === this.active) this.em.emit("level", { rms, source: "mic" });
    });
    b.on("outLevel", ({ rms }) => {
      if (b === this.active) this.em.emit("level", { rms, source: "nonna" });
    });
    b.on("speaking", ({ on }) => this.onSpeaking(b, on));
    b.on("status", (s: VoiceStatus) => {
      this.em.emit("status", s);
      this.changed();
    });
    b.on("error", ({ message }) => this.em.emit("error", { message, engine: b.kind }));
  }

  private onSpeaking(b: Backend, on: boolean): void {
    if (this.speaking === on) return;
    this.speaking = on;
    clearTimeout(this.gateTimer);
    if (on) {
      b.setGated(true);
    } else {
      // Room echo / reverb tail after the last sample.
      this.gateTimer = window.setTimeout(() => b.setGated(false), SPEECH_TAIL_MS);
      if (this.swapPending) this.requestSwap();
    }
    this.em.emit("speaking", { on });
    this.changed();
  }

  private onHeard(b: Backend, p: BackendEvents["heard"]): void {
    if (b !== this.active) return;
    if (p.text.trim()) this.em.emit("heard", { text: p.text, final: p.final });
    const m = matchWake(p.text);
    const engine: EngineKind = b.kind;
    const latency = p.latencyMs !== undefined ? { latencyMs: p.latencyMs } : {};
    if (m.woke) {
      if (!this.wokeThisUtterance) {
        this.wokeThisUtterance = true;
        // Barge-in: saying her name stops her.
        if (this.speaking) this.cancelSpeech();
        this.em.emit("wake", {});
      }
      this.setConversation(true);
      if (m.rest) this.em.emit("transcript", { text: m.rest, final: p.final, engine, ...latency });
    } else if (this.conversation) {
      this.em.emit("transcript", { text: p.text, final: p.final, engine, ...latency });
    }
    if (p.final) this.wokeThisUtterance = false;
  }

  private onVisibility = (): void => {
    if (document.visibilityState === "hidden") {
      this.hiddenAt = performance.now();
      return;
    }
    // iOS ends mic tracks when the tab is backgrounded or the screen locks. Re-acquire after a real
    // absence (not for quick visibility blips). Web Speech restarts itself via its `end` handler.
    const away = performance.now() - this.hiddenAt;
    if (this.listening && this.active === this.models && away > 1000) {
      const b = this.active;
      void b
        .stopListening()
        .then(() => b.startListening())
        .catch((err: unknown) => this.em.emit("error", { message: `mic resume failed: ${String(err)}`, engine: b.kind }));
    }
  };

  private buildSnapshot(): VoiceSnapshot {
    const idle = (engine: EngineKind): VoiceStatus => ({ engine, phase: "idle", progress: 0, detail: "" });
    return {
      active: this.active.kind,
      preference: this.preference,
      listening: this.listening,
      speaking: this.speaking,
      conversation: this.conversation,
      unlocked: this.unlocked,
      status: { webspeech: this.webspeech.status, models: this.models?.status ?? idle("models") },
    };
  }

  private changed(): void {
    this.snapshot = this.buildSnapshot();
    for (const fn of this.subs) fn();
  }
}

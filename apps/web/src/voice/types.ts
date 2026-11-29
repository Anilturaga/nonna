/**
 * Public voice contract. Everything outside `src/voice/` should depend only on
 * these types plus `useVoice()` / `getVoice()` from `./index`.
 */

export type EngineKind = "models" | "webspeech";
export type EnginePhase = "idle" | "loading" | "ready" | "error";
/** User/URL preference. "auto" = start on Web Speech, hot-swap to models when loaded. */
export type EnginePreference = "auto" | EngineKind;

export interface VoiceStatus {
  engine: EngineKind;
  phase: EnginePhase;
  /** 0..1 download/init progress (only meaningful while loading). */
  progress: number;
  detail: string;
}

export interface VoiceEventMap {
  /** The wake word was heard. Conversation mode is now on. */
  wake: Record<string, never>;
  /** A user utterance, wake word stripped. `final: false` is an interim (Web Speech only). */
  transcript: { text: string; final: boolean; engine: EngineKind; latencyMs?: number };
  /** Everything the mic hears (wake word or not), for live captions. Gated while Nonna talks. */
  heard: { text: string; final: boolean };
  /** Nonna started/stopped talking. */
  speaking: { on: boolean };
  /** Audio level 0..1 for the waveform. `source` = whose voice it is. */
  level: { rms: number; source: "mic" | "nonna" };
  /** Engine load/health status. Emitted for both engines independently. */
  status: VoiceStatus;
  /** The engine that is currently driving mic + speech changed. */
  active: { engine: EngineKind };
  /** Conversation mode toggled (on after wake, off ~8s after Nonna stops talking). */
  conversation: { on: boolean };
  /** Mic is listening (engine started) or not. */
  listening: { on: boolean };
  /** Non-fatal problems worth surfacing in a dev UI. */
  error: { message: string; engine?: EngineKind };
}

export type VoiceEventName = keyof VoiceEventMap;
export type VoiceListener<K extends VoiceEventName> = (payload: VoiceEventMap[K]) => void;

export interface SpeakOptions {
  /** Kokoro voice id (models engine). Ignored by Web Speech. */
  voice?: string;
  /** 0.5..2, default ~0.95 for an unhurried nana. */
  speed?: number;
}

export interface VoiceEngine {
  /** Call from a tap/click. Creates+resumes the AudioContext, primes speechSynthesis (iOS). */
  unlock(): Promise<void>;
  /** Start listening (asks for mic permission). Idempotent. */
  start(): Promise<void>;
  stop(): void;
  /** Speak text; resolves when the audio has finished (or was cancelled). */
  speak(text: string, opts?: SpeakOptions): Promise<void>;
  cancelSpeech(): void;
  on<K extends VoiceEventName>(event: K, fn: VoiceListener<K>): () => void;
  /** Force conversation mode on (e.g. the user tapped the mic button instead of saying "Nonna"). */
  setConversation(on: boolean): void;
  /** Feed text as if it had been heard (dev/testing, or a typed fallback). */
  /** as if the mic heard it; `final: false` is a partial (the words still coming) */
  injectTranscript(text: string, final?: boolean): void;
  /** Change + persist the engine preference (`?voice=` does the same from the URL). */
  setPreference(p: EnginePreference): void;
  /** Change notifications for `getSnapshot()` (useSyncExternalStore). */
  subscribe(fn: () => void): () => void;
  /** Stable object; replaced (not mutated) on every change. */
  getSnapshot(): VoiceSnapshot;
}

export interface VoiceSnapshot {
  active: EngineKind | null;
  preference: EnginePreference;
  listening: boolean;
  speaking: boolean;
  conversation: boolean;
  unlocked: boolean;
  status: Record<EngineKind, VoiceStatus>;
}

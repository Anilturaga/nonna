/**
 * Internal engine interface. Both engines (models, webspeech) implement this; the controller
 * (`controller.ts`) layers wake word, conversation mode, echo gating and hot-swapping on top and
 * exposes the public `VoiceEngine`.
 */
import type { EngineKind, SpeakOptions, VoiceStatus } from "./types";

export interface BackendEvents {
  /** Raw recognised speech (wake word NOT stripped). */
  heard: { text: string; final: boolean; latencyMs?: number };
  /** Mic level 0..1. */
  micLevel: { rms: number };
  /** Nonna's output level 0..1. */
  outLevel: { rms: number };
  speaking: { on: boolean };
  status: VoiceStatus;
  error: { message: string };
}

export type BackendListener<K extends keyof BackendEvents> = (p: BackendEvents[K]) => void;

export interface Backend {
  readonly kind: EngineKind;
  readonly status: VoiceStatus;
  /** Download/initialise. Safe to call before any user gesture. Resolves when ready, rejects on failure. */
  load(): Promise<void>;
  /** Called from a user gesture. */
  unlock(): Promise<void>;
  startListening(): Promise<void>;
  stopListening(): Promise<void>;
  speak(text: string, opts: SpeakOptions): Promise<void>;
  cancelSpeech(): void;
  /** Ignore the mic while Nonna talks (+ a short echo tail). */
  setGated(on: boolean): void;
  on<K extends keyof BackendEvents>(event: K, fn: BackendListener<K>): () => void;
  dispose(): void;
}

/** Tiny typed emitter for backends. */
export class BackendEmitter {
  private ls = new Map<keyof BackendEvents, Set<(p: never) => void>>();

  on<K extends keyof BackendEvents>(event: K, fn: BackendListener<K>): () => void {
    let set = this.ls.get(event);
    if (!set) this.ls.set(event, (set = new Set()));
    set.add(fn as (p: never) => void);
    return () => {
      set.delete(fn as (p: never) => void);
    };
  }

  emit<K extends keyof BackendEvents>(event: K, payload: BackendEvents[K]): void {
    const set = this.ls.get(event);
    if (!set) return;
    for (const fn of set) (fn as BackendListener<K>)(payload);
  }
}

import { useEffect, useRef, useSyncExternalStore } from "react";
import { VoiceController } from "./controller";
import type { VoiceEngine, VoiceEventMap, VoiceEventName, VoiceSnapshot } from "./types";

let instance: VoiceController | null = null;

/** The app-wide voice engine (created lazily; model download starts on first call). */
export function getVoice(): VoiceController {
  if (!instance) {
    instance = new VoiceController();
    // ?demo: lets a recording script "speak" (window.__nonnaVoice.injectTranscript(text, final))
    if (typeof location !== "undefined" && new URLSearchParams(location.search).has("demo")) (window as Window & { __nonnaVoice?: VoiceController }).__nonnaVoice = instance;
  }
  return instance;
}

export function useVoice(): { voice: VoiceEngine; state: VoiceSnapshot } {
  const voice = getVoice();
  const state = useSyncExternalStore(
    (fn) => voice.subscribe(fn),
    () => voice.getSnapshot(),
  );
  return { voice, state };
}

/** Subscribe to a voice event for the component's lifetime. The handler may change between renders. */
export function useVoiceEvent<K extends VoiceEventName>(event: K, handler: (payload: VoiceEventMap[K]) => void): void {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => getVoice().on(event, (p) => ref.current(p)), [event]);
}

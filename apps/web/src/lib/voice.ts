// Voice adapter. Codes against src/voice/types.ts only. When src/voice/index.ts exists
// (exporting getVoice() and optionally VoiceLab), it is picked up via import.meta.glob; until then a small stub
// (speechSynthesis for speech, no recognition; injectTranscript for typing/dev) stands in.
import type { ComponentType } from "react";
import type { VoiceEngine, VoiceEventMap, VoiceEventName, VoiceListener, VoiceSnapshot } from "../voice/types";

interface VoiceModule { getVoice?: () => VoiceEngine; VoiceLab?: ComponentType }
const found = import.meta.glob<VoiceModule>("../voice/index.ts");

let engine: Promise<VoiceEngine> | null = null;
export function loadVoice(): Promise<VoiceEngine> {
  engine ??= (async () => {
    const load = Object.values(found)[0];
    if (load) {
      try {
        const m = await load();
        if (m.getVoice) return m.getVoice();
      } catch (err) {
        console.warn("[voice] module failed, using stub", err);
      }
    }
    return createStub();
  })();
  return engine;
}

export async function loadVoiceLab(): Promise<ComponentType | null> {
  const load = Object.values(found)[0];
  if (!load) return null;
  return (await load()).VoiceLab ?? null;
}

function createStub(): VoiceEngine {
  const subs: { [K in VoiceEventName]?: Set<VoiceListener<K>> } = {};
  const emit = <K extends VoiceEventName>(k: K, p: VoiceEventMap[K]): void => {
    const set = subs[k] as Set<VoiceListener<K>> | undefined;
    set?.forEach((fn) => fn(p));
  };
  const snap: VoiceSnapshot = {
    active: "webspeech", preference: "webspeech", listening: false, speaking: false, conversation: false, unlocked: false,
    status: {
      webspeech: { engine: "webspeech", phase: "ready", progress: 1, detail: "stub" },
      models: { engine: "models", phase: "idle", progress: 0, detail: "not loaded" },
    },
  };
  return {
    async unlock() {
      snap.unlocked = true;
      try { speechSynthesis.speak(new SpeechSynthesisUtterance("")); } catch { /* no speech */ }
    },
    async start() {
      snap.listening = true;
      emit("listening", { on: true });
    },
    stop() {
      snap.listening = false;
      emit("listening", { on: false });
    },
    speak(text, opts) {
      return new Promise<void>((resolve) => {
        snap.speaking = true;
        emit("speaking", { on: true });
        const done = (): void => {
          snap.speaking = false;
          emit("speaking", { on: false });
          resolve();
        };
        try {
          const u = new SpeechSynthesisUtterance(text);
          u.rate = opts?.speed ?? 0.95;
          u.onend = done;
          u.onerror = done;
          speechSynthesis.speak(u);
          // headless browsers never fire onend
          setTimeout(() => snap.speaking && done(), 1200 + text.length * 70);
        } catch {
          setTimeout(done, 1200 + text.length * 50);
        }
      });
    },
    cancelSpeech() {
      try { speechSynthesis.cancel(); } catch { /* none */ }
    },
    on(event, fn) {
      const set = (subs[event] ??= new Set() as never) as Set<typeof fn>;
      set.add(fn);
      return () => set.delete(fn);
    },
    setConversation(on) {
      snap.conversation = on;
      emit("conversation", { on });
    },
    injectTranscript(text) {
      emit("transcript", { text, final: true, engine: "webspeech" });
    },
    setPreference() { /* stub has one engine */ },
    subscribe() { return () => undefined; },
    getSnapshot: () => ({ ...snap }),
  };
}

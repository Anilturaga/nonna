/**
 * Voice public entry. Import only from here outside `src/voice/`.
 *
 *   const { voice, state } = useVoice();
 *   <button onClick={() => { void voice.unlock(); void voice.start(); }}>Start</button>
 *   useVoiceEvent("transcript", (t) => t.final && send(t.text));
 *   await voice.speak("Low and slow, dear.");
 */
export type {
  EngineKind,
  EnginePhase,
  EnginePreference,
  SpeakOptions,
  VoiceEngine,
  VoiceEventMap,
  VoiceEventName,
  VoiceListener,
  VoiceSnapshot,
  VoiceStatus,
} from "./types";
export { getVoice, useVoice, useVoiceEvent } from "./useVoice";
export { matchWake } from "./wake";
export { VoiceLab } from "./VoiceLab";

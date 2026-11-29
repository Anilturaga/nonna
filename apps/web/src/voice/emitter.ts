import type { VoiceEventMap, VoiceEventName, VoiceListener } from "./types";

type ListenerSet = { [K in VoiceEventName]?: Set<VoiceListener<K>> };

export class VoiceEmitter {
  private listeners: ListenerSet = {};

  on<K extends VoiceEventName>(event: K, fn: VoiceListener<K>): () => void {
    const set = (this.listeners[event] ??= new Set<VoiceListener<K>>() as ListenerSet[K]) as Set<VoiceListener<K>>;
    set.add(fn);
    return () => {
      set.delete(fn);
    };
  }

  emit<K extends VoiceEventName>(event: K, payload: VoiceEventMap[K]): void {
    const set = this.listeners[event] as Set<VoiceListener<K>> | undefined;
    if (!set) return;
    for (const fn of set) {
      try {
        fn(payload);
      } catch (err) {
        console.error(`[voice] listener for "${event}" threw`, err);
      }
    }
  }
}

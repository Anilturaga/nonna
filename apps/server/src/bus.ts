// Single in-process event bus feeding every SSE client.
// Every event gets a sequence number and the last few hundred are kept, so a screen that dropped its stream
// (tab hidden, iPad asleep, network blip) can ask for what it missed instead of being left "thinking".
import type { ServerEvent } from "@nonna/shared";

export interface Numbered { id: number; at: number; e: ServerEvent }
type Listener = (e: ServerEvent, id: number) => void;
const listeners = new Set<Listener>();
const recent: Numbered[] = [];
const KEEP = 400;
let seq = 0;

export const bus = {
  emit(e: ServerEvent): void {
    const id = ++seq;
    recent.push({ id, at: Date.now(), e });
    if (recent.length > KEEP) recent.splice(0, recent.length - KEEP);
    for (const l of listeners) {
      try {
        l(e, id);
      } catch (err) {
        console.error("[bus] listener failed", err);
      }
    }
  },
  subscribe(l: Listener): () => void {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  /** events after `id`. Stale speech is dropped (hearing a minute-old line is worse than missing it). */
  since(id: number, now = Date.now()): Numbered[] {
    return recent.filter((x) => x.id > id && !(x.e.type === "say" && now - x.at > 30_000));
  },
  get last(): number {
    return seq;
  },
  get size(): number {
    return listeners.size;
  },
};

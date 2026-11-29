// Nonna's speech: lines (ui.say, ask, timers) queue and are spoken in order; a line's focus glows while it's spoken.
// Waking Nonna or sending a new message stops it all. Only one tab speaks (see shell/nonna.tsx).
import { create } from "zustand";

export interface Beat { text: string; focus?: string | undefined }
type Job = { kind: "reply"; id: string; beats: Beat[] } | { kind: "line"; beat: Beat };

interface BeatState {
  /** the reply being played (panel id) and the beat index within it; index === beats.length means "all shown" */
  replyId: string | null;
  index: number;
  focus: string | null;
}
export const useBeats = create<BeatState>()(() => ({ replyId: null, index: 0, focus: null }));

/** is this focus key being pointed at right now? */
export const useFocus = (key: string | undefined): boolean => useBeats((s) => !!key && s.focus === key);
/** how far has reply `id` revealed? Infinity when it isn't playing (show everything). */
export const useRevealIndex = (id: string | undefined): number => useBeats((s) => (id && s.replyId === id ? s.index : Infinity));

type Speak = (text: string) => Promise<void>;
let speak: Speak = async () => undefined;
let cancel: () => void = () => undefined;
let onLine: (text: string) => void = () => undefined;
const queue: Job[] = [];
let gen = 0;
let running = false;

export const beats = {
  configure(o: { speak: Speak; cancel: () => void; onLine: (text: string) => void }): void {
    speak = o.speak;
    cancel = o.cancel;
    onLine = o.onLine;
  },
  reply(id: string, list: Beat[]): void {
    queue.push({ kind: "reply", id, beats: list });
    void pump();
  },
  line(text: string, focus?: string): void {
    queue.push({ kind: "line", beat: { text, focus } });
    void pump();
  },
  /** stop talking now and reveal everything */
  stop(): void {
    gen++;
    queue.length = 0;
    cancel();
    useBeats.setState({ replyId: null, index: 0, focus: null });
  },
};

async function pump(): Promise<void> {
  if (running) return;
  running = true;
  const my = gen;
  try {
    while (queue.length && my === gen) {
      const job = queue.shift()!;
      const list = job.kind === "reply" ? job.beats : [job.beat];
      const id = job.kind === "reply" ? job.id : null;
      for (let i = 0; i < list.length && my === gen; i++) {
        const b = list[i]!;
        useBeats.setState({ replyId: id, index: i, focus: b.focus ?? null });
        onLine(b.text);
        await speak(b.text);
        if (my === gen) await new Promise((r) => setTimeout(r, 180)); // a breath between beats
      }
      if (my === gen) useBeats.setState({ replyId: id, index: list.length, focus: null });
    }
  } finally {
    running = false;
    if (my !== gen && queue.length) void pump();
  }
}

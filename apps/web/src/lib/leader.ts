// One tab speaks and listens at a time: the one most recently shown or touched claims it, the others go quiet.
const id = Math.random().toString(36).slice(2);
const ch = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("nonna-voice") : null;
let leader = true;
const subs = new Set<(lead: boolean) => void>();
const setLeader = (v: boolean): void => {
  if (leader === v) return;
  leader = v;
  subs.forEach((f) => f(v));
};
ch?.addEventListener("message", (e: MessageEvent<{ claim: string }>) => {
  if (e.data?.claim && e.data.claim !== id) setLeader(false);
});

export const isVoiceLeader = (): boolean => leader;
export function claimVoice(): void {
  ch?.postMessage({ claim: id });
  setLeader(true);
}
export function onVoiceLeader(fn: (lead: boolean) => void): () => void {
  subs.add(fn);
  return () => subs.delete(fn);
}

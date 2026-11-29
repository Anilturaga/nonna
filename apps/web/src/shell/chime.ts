// Nonna's voice is a chime now: a soft two-note bell when she says something (her line shows in the bar), and a
// gentle rising three-note one when she asks you something. Synthesised with WebAudio, so there's nothing to load.
let ctx: AudioContext | null = null;
const audio = (): AudioContext | null => {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
};
// browsers only allow sound after a touch: the first one wakes the audio
addEventListener("pointerdown", () => void audio(), { capture: true });

function bell(c: AudioContext, freq: number, at: number, gain = 0.12, len = 1.1): void {
  const t = c.currentTime + at;
  const out = c.createGain();
  out.gain.setValueAtTime(0, t);
  out.gain.linearRampToValueAtTime(gain, t + 0.012);
  out.gain.exponentialRampToValueAtTime(0.0001, t + len);
  out.connect(c.destination);
  // a warm bell: the note plus a quiet octave and fifth above
  for (const [mult, g] of [[1, 1], [2, 0.18], [3, 0.06]] as const) {
    const o = c.createOscillator();
    const og = c.createGain();
    o.type = "sine";
    o.frequency.value = freq * mult;
    og.gain.value = g;
    o.connect(og).connect(out);
    o.start(t);
    o.stop(t + len + 0.05);
  }
}

export function chime(kind: "say" | "ask"): void {
  const c = audio();
  if (!c) return;
  if (kind === "say") { bell(c, 659.25, 0); bell(c, 880, 0.13, 0.09); }           // E5, A5
  else { bell(c, 587.33, 0, 0.1); bell(c, 739.99, 0.14, 0.1); bell(c, 880, 0.28, 0.1, 1.4); } // D5, F#5, A5
}

/** how long a line stays in the bar: long enough to read at a glance */
export const readMs = (text: string): number => Math.min(10_000, 2_600 + text.length * 55);

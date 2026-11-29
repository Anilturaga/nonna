/**
 * Dev test bench for the voice stack (mounted by the frontend at `?lab=voice`).
 * URL knobs: ?voice=webspeech|models|auto  ?models=hf|local  ?assets=cdn|local  ?asr=tiny|base
 *            ?asrdevice=wasm  ?tts=webgpu
 */
import { useEffect, useState, type CSSProperties } from "react";
import { getVoice, useVoice, useVoiceEvent } from "./useVoice";
import type { EngineKind, EnginePreference, VoiceStatus } from "./types";
import { DEFAULT_TTS_VOICE } from "./config";

interface LogLine {
  t: number;
  kind: string;
  text: string;
}

const box: CSSProperties = { border: "1px solid #ddd", borderRadius: 12, padding: 12, background: "#fffdf8" };
const btn: CSSProperties = { fontSize: 18, padding: "10px 16px", borderRadius: 10, border: "1px solid #bbb", background: "#fff" };

/** Decode any audio file and resample to 16 kHz mono for Moonshine. */
async function fileTo16k(file: File): Promise<Float32Array> {
  const buf = await file.arrayBuffer();
  const tmp = new OfflineAudioContext(1, 1, 16000);
  const decoded = await tmp.decodeAudioData(buf);
  const off = new OfflineAudioContext(1, Math.ceil(decoded.duration * 16000), 16000);
  const src = off.createBufferSource();
  src.buffer = decoded;
  src.connect(off.destination);
  src.start();
  const out = await off.startRendering();
  return out.getChannelData(0);
}

function StatusRow({ s, active }: { s: VoiceStatus; active: boolean }) {
  const color = s.phase === "ready" ? "#2a7" : s.phase === "error" ? "#c33" : s.phase === "loading" ? "#d80" : "#999";
  return (
    <div style={{ display: "grid", gridTemplateColumns: "120px 80px 1fr", gap: 8, alignItems: "center" }}>
      <b>
        {s.engine}
        {active ? " ●" : ""}
      </b>
      <span style={{ color }}>{s.phase}</span>
      <div>
        <div style={{ height: 8, background: "#eee", borderRadius: 4 }}>
          <div style={{ width: `${Math.round(s.progress * 100)}%`, height: 8, background: color, borderRadius: 4 }} />
        </div>
        <small style={{ color: "#666" }}>{s.detail}</small>
      </div>
    </div>
  );
}

function Meter({ label, v }: { label: string; v: number }) {
  return (
    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
      <span style={{ width: 60 }}>{label}</span>
      <div style={{ flex: 1, height: 14, background: "#eee", borderRadius: 7 }}>
        <div style={{ width: `${Math.min(100, v * 100)}%`, height: 14, background: "#e08a3c", borderRadius: 7, transition: "width 60ms" }} />
      </div>
    </div>
  );
}

export function VoiceLab() {
  const { voice, state } = useVoice();
  const ctl = getVoice();
  const [log, setLog] = useState<LogLine[]>([]);
  const [interim, setInterim] = useState("");
  const [mic, setMic] = useState(0);
  const [out, setOut] = useState(0);
  const [text, setText] = useState("Well hello, dear. Let's get that gravy nice and thick. Whisk in a spoonful of flour, then let it bubble for two minutes.");
  const [kVoice, setKVoice] = useState(DEFAULT_TTS_VOICE);
  const [info, setInfo] = useState("");

  const add = (kind: string, t: string) => setLog((l) => [{ t: Date.now(), kind, text: t }, ...l].slice(0, 80));

  useVoiceEvent("transcript", (p) => {
    if (p.final) {
      setInterim("");
      add("you", `${p.text}  [${p.engine}${p.latencyMs !== undefined ? `, ${Math.round(p.latencyMs)} ms` : ""}]`);
    } else setInterim(p.text);
  });
  useVoiceEvent("wake", () => add("wake", "Nonna!"));
  useVoiceEvent("speaking", (p) => add("tts", p.on ? "speaking…" : "done"));
  useVoiceEvent("active", (p) => add("engine", `now using ${p.engine}`));
  useVoiceEvent("conversation", (p) => add("conv", p.on ? "conversation on" : "conversation off"));
  useVoiceEvent("error", (p) => add("error", `${p.engine ?? ""} ${p.message}`));
  useVoiceEvent("level", (p) => (p.source === "mic" ? setMic(p.rms) : setOut(p.rms)));

  useEffect(() => {
    // Expose for headless testing / the console.
    (window as Window & { __voice?: unknown }).__voice = ctl;
    const id = setInterval(() => setInfo(JSON.stringify(ctl.models?.info ?? null, null, 1)), 1000);
    return () => clearInterval(id);
  }, [ctl]);

  const voices = ctl.models?.info.tts?.voices ?? [DEFAULT_TTS_VOICE];
  const engines: EngineKind[] = ["webspeech", "models"];

  return (
    <div style={{ fontFamily: "system-ui, sans-serif", padding: 20, display: "grid", gap: 12, gridTemplateColumns: "1fr 1fr", maxWidth: 1180 }}>
      <div style={{ ...box, gridColumn: "1 / span 2", display: "grid", gap: 8 }}>
        <h2 style={{ margin: 0 }}>Nonna voice lab</h2>
        {engines.map((e) => (
          <StatusRow key={e} s={state.status[e]} active={state.active === e} />
        ))}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <button
            style={btn}
            onClick={() => {
              void voice.unlock();
              void voice.start();
            }}
          >
            Tap to start
          </button>
          <button style={btn} onClick={() => voice.stop()}>
            Stop mic
          </button>
          <button style={btn} onClick={() => voice.setConversation(!state.conversation)}>
            Conversation: {state.conversation ? "on" : "off"}
          </button>
          <label>
            Engine{" "}
            <select
              value={state.preference}
              onChange={(e) => voice.setPreference(e.target.value as EnginePreference)}
              style={{ fontSize: 16 }}
            >
              <option value="auto">auto</option>
              <option value="webspeech">webspeech</option>
              <option value="models">models</option>
            </select>
          </label>
          <span>
            listening: {String(state.listening)} · speaking: {String(state.speaking)} · unlocked: {String(state.unlocked)}
          </span>
        </div>
        <Meter label="mic" v={mic} />
        <Meter label="nonna" v={out} />
      </div>

      <div style={{ ...box, display: "grid", gap: 8, alignContent: "start" }}>
        <h3 style={{ margin: 0 }}>Speak</h3>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} style={{ fontSize: 16 }} />
        <div style={{ display: "flex", gap: 8 }}>
          <button
            style={btn}
            onClick={() => {
              void voice.unlock();
              void voice.speak(text, { voice: kVoice });
            }}
          >
            Speak
          </button>
          <button style={btn} onClick={() => voice.cancelSpeech()}>
            Cancel
          </button>
          <select value={kVoice} onChange={(e) => setKVoice(e.target.value)} style={{ fontSize: 16 }}>
            {voices.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </div>
        <h3 style={{ margin: "8px 0 0" }}>Test input</h3>
        <button style={btn} onClick={() => voice.injectTranscript("Nonna, is the gravy thick enough?")}>
          Inject "Nonna, is the gravy thick enough?"
        </button>
        <label>
          Transcribe an audio file (models engine):{" "}
          <input
            type="file"
            accept="audio/*"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void fileTo16k(f).then((a) => ctl.feedAudio(a));
            }}
          />
        </label>
        <pre style={{ fontSize: 11, maxHeight: 260, overflow: "auto", background: "#f6f3ea", padding: 8 }}>{info}</pre>
      </div>

      <div style={{ ...box, alignContent: "start" }}>
        <h3 style={{ margin: 0 }}>Heard</h3>
        <div style={{ color: "#888", minHeight: 22 }}>{interim}</div>
        <div style={{ maxHeight: 520, overflow: "auto", fontSize: 14 }}>
          {log.map((l) => (
            <div key={`${l.t}-${l.kind}-${l.text}`}>
              <span style={{ color: "#999" }}>{new Date(l.t).toLocaleTimeString()}</span> <b>{l.kind}</b> {l.text}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

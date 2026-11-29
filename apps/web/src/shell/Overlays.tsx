// The camera sheet and the passcode gate.
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Camera as CameraIcon, Image, X } from "@phosphor-icons/react";
import { NonnaFace } from "../art";
import { api } from "../lib/api";
import { dataStore } from "../data/store";
import { useView } from "../stores/view";
import { useNonna } from "./nonna";

export function CameraSheet() {
  const open = useView((v) => v.cameraOpen);
  const set = useView((v) => v.set);
  const { say, dock } = useNonna();
  const video = useRef<HTMLVideoElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    dock.send({ type: "CAMERA", open });
    if (!open) return;
    let stream: MediaStream | null = null;
    setErr(null);
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 } }, audio: false })
      .then((s) => {
        stream = s;
        if (video.current) {
          video.current.srcObject = s;
          void video.current.play();
        }
      })
      .catch(() => setErr("I can’t see the camera. Pick a photo instead?"));
    if (!navigator.mediaDevices) setErr("I can’t see the camera. Pick a photo instead?");
    return () => stream?.getTracks().forEach((t) => t.stop());
  }, [open, dock]);

  if (!open) return null;
  const send = async (blob: Blob): Promise<void> => {
    setSending(true);
    try {
      const { photoId } = await api.photo(blob);
      set({ cameraOpen: false });
      await say("Have a look at this.", photoId);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "That didn’t send.");
    } finally {
      setSending(false);
    }
  };
  const snap = (): void => {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement("canvas");
    const scale = Math.min(1, 1280 / v.videoWidth);
    c.width = v.videoWidth * scale;
    c.height = v.videoHeight * scale;
    c.getContext("2d")?.drawImage(v, 0, 0, c.width, c.height);
    c.toBlob((b) => b && void send(b), "image/jpeg", 0.85);
  };
  return (
    <div className="veil" onPointerUp={(e) => e.target === e.currentTarget && set({ cameraOpen: false })}>
      <section className="camera" role="dialog" aria-label="show Nonna">
        <div className="viewfinder">
          {err ? <p className="q">{err}</p> : <video ref={video} playsInline muted />}
        </div>
        <div className="cam-row">
          <button type="button" className="round" aria-label="close" onClick={() => set({ cameraOpen: false })}><X size={20} weight="light" /></button>
          <button type="button" className="shutter" aria-label="take photo" onClick={snap} disabled={!!err || sending}><CameraIcon size={28} weight="light" /></button>
          <button type="button" className="round" aria-label="choose a photo" onClick={() => file.current?.click()}><Image size={20} weight="light" /></button>
          <input ref={file} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void send(f); }} />
        </div>
      </section>
    </div>
  );
}

export function PasscodeGate() {
  const need = useView((v) => v.needPasscode);
  const set = useView((v) => v.set);
  const [code, setCode] = useState("");
  const [wrong, setWrong] = useState(false);
  if (!need) return null;
  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    const ok = await api.auth(code).catch(() => false);
    if (ok) {
      set({ needPasscode: false });
      await dataStore.resync();
    } else setWrong(true);
  };
  return (
    <div className="gate">
      <form onSubmit={(e) => void submit(e)}>
        <NonnaFace mood={wrong ? "think" : "happy"} size={96} />
        <h1 className="hd hd-l">Who’s there?</h1>
        <input type="password" inputMode="numeric" autoFocus value={code} onChange={(e) => { setCode(e.target.value); setWrong(false); }} placeholder="passcode" aria-label="passcode" />
        <p className="q">{wrong ? "Not quite, love. Try again." : " "}</p>
      </form>
    </div>
  );
}

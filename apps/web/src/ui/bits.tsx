// Small shared pieces for the screen components.
import type { ReactNode } from "react";
import { Drop, Ear, Eye, Hand, Thermometer, Timer, Wind } from "@phosphor-icons/react";
import type { Signal } from "@nonna/shared";

export function SignalIcon({ kind, size = 20 }: { kind: Signal["kind"]; size?: number }) {
  const p = { size, weight: "light" as const };
  switch (kind) {
    case "sound": return <Ear {...p} />;
    case "texture": return <Hand {...p} />;
    case "temperature": return <Thermometer {...p} />;
    case "time": return <Timer {...p} />;
    case "smell": return <Wind {...p} />;
    case "look": return <Eye {...p} />;
    case "color": return <Drop {...p} />;
  }
}

export function Signals({ signals, big }: { signals: Signal[]; big?: boolean }) {
  if (!signals.length) return null;
  return (
    <ul className={`signals${big ? " big" : ""}`}>
      {signals.map((s, i) => (
        <li key={i}>
          {s.kind === "color" && s.from && s.to ? (
            <span className="sw" aria-hidden>
              <i style={{ background: s.from }} />
              <i style={{ background: s.to }} />
            </span>
          ) : (
            <span className="sig-ic" aria-hidden><SignalIcon kind={s.kind} size={big ? 22 : 18} /></span>
          )}
          <span>{s.text}</span>
        </li>
      ))}
    </ul>
  );
}

export const Quiet = ({ children }: { children: ReactNode }) => <p className="quiet-empty">{children}</p>;


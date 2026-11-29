// Whatever Nonna is talking about glows: elements tagged data-focus="<key>" get .is-focus while a beat points at them.
import { useEffect } from "react";
import { useBeats } from "../stores/beats";

export function FocusGlow() {
  const focus = useBeats((s) => s.focus);
  useEffect(() => {
    if (!focus) return;
    const els = Array.from(document.querySelectorAll(`[data-focus="${CSS.escape(focus)}"]`));
    els.forEach((el) => el.classList.add("is-focus"));
    els[0]?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
    return () => els.forEach((el) => el.classList.remove("is-focus"));
  }, [focus]);
  return null;
}

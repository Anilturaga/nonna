import { lazy, Suspense, useEffect, type ComponentType } from "react";
import { PaintDefs } from "./art";
import { dataStore } from "./data/store";
import { loadVoiceLab } from "./lib/voice";
import { Dock } from "./shell/Dock";
import { NonnaProvider } from "./shell/nonna";
import { CameraSheet, PasscodeGate } from "./shell/Overlays";
import { FocusGlow } from "./shell/FocusGlow";
import { Kitchen } from "./ui/kitchen";

const VoiceLab = lazy(async (): Promise<{ default: ComponentType }> => {
  const Lab = await loadVoiceLab();
  return { default: Lab ?? (() => <p className="quiet-empty">The voice lab isn’t built yet.</p>) };
});

export function App() {
  if (new URLSearchParams(location.search).get("lab") === "voice") {
    return (
      <Suspense fallback={null}>
        <VoiceLab />
      </Suspense>
    );
  }
  return (
    <NonnaProvider>
      <Shell />
    </NonnaProvider>
  );
}

function Shell() {
  useEffect(() => {
    void dataStore.loadAll();
  }, []);
  return (
    <>
      <PaintDefs />
      <Kitchen />
      <Dock />
      <FocusGlow />
      <CameraSheet />
      <PasscodeGate />
    </>
  );
}

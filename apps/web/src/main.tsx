import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./styles/paper.css";
import "./styles/base.css";
import "./styles/kitchen.css";

const root = document.getElementById("root");
if (!root) throw new Error("#root element not found");

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// the stage takes the window's own shape (edge objects hug the real edges), scaled so 1194×834 always fits
const fit = (): void => {
  const s = Math.min(innerWidth / 1194, innerHeight / 834);
  const root = document.documentElement.style;
  root.setProperty("--s", String(s));
  root.setProperty("--rw", `${innerWidth / s}px`);
  root.setProperty("--rh", `${innerHeight / s}px`);
};
fit();
addEventListener("resize", fit);

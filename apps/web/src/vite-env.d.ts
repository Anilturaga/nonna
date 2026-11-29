/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Set to "true" to open the Stately inspector for xstate machines (dev only). */
  readonly VITE_XSTATE_INSPECT?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

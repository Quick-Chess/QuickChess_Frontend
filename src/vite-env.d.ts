/// <reference types="vite/client" />

/** Build-time settings read through import.meta.env (see .env.example). */
interface ImportMetaEnv {
  /** The backend's address, e.g. https://chess-api.example.com. Unset in development. */
  readonly VITE_BACKEND_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

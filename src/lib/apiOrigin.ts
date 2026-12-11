// Backend origin for our /api/* routes. Production builds default to the Render
// service; override with VITE_API_URL at build time if that ever changes. Local
// dev stays same-origin (empty), where `tsx server.ts` serves the SPA and API
// together. Kept apart from apiBase.ts so public pages can use it without
// loading Firebase.
const PROD_API_URL = "https://nok-os-api.onrender.com";
export const API_BASE_URL =
  import.meta.env.VITE_API_URL || (import.meta.env.PROD ? PROD_API_URL : "");

import { auth } from "./firebase";

import { API_BASE_URL } from "./apiOrigin";
export { API_BASE_URL };

// Wraps fetch() for our own /api/* routes: prefixes the API host and attaches
// the signed-in staff member's Firebase ID token so the server can verify the caller.
export async function apiFetch(path: string, options: RequestInit = {}): Promise<Response> {
  const headers = new Headers(options.headers || {});
  const user = auth.currentUser;
  if (user) {
    const idToken = await user.getIdToken();
    headers.set("Authorization", `Bearer ${idToken}`);
  }
  return fetch(`${API_BASE_URL}${path}`, { ...options, headers });
}

// Readable message from a failed API response ({ error } JSON or plain text).
export async function apiErrorMessage(response: Response, fallback: string): Promise<string> {
  const text = await response.text().catch(() => "");
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed.error === "string") return parsed.error;
  } catch {
    // not JSON
  }
  return text || fallback;
}

import { API_BASE_URL } from "./apiOrigin";

// Tells the API that a visitor or client just wrote a record (a lead, a call
// booking, a calendar review), so staff get notified. The server reads the
// record itself and ignores anything stale or already notified. Never throws
// and never delays the visitor: it is fire-and-forget.
export function reportEvent(event: "lead" | "booking" | "calendar_review", id: string) {
  try {
    fetch(`${API_BASE_URL}/api/notify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event, id }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // ignore
  }
}

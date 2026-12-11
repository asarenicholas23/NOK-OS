/**
 * Staff notifications: new leads, discovery-call bookings and client responses
 * (calendar approvals, proposal views, comments and payments).
 *
 * Every notification is saved to notifications/{key} (read live by the bell in
 * the OS top bar) and pushed to whichever outside channels are configured:
 *  - Telegram: TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID (comma-separated for several chats)
 *  - Email via Resend: RESEND_API_KEY + NOTIFY_EMAIL_TO (comma-separated), NOTIFY_EMAIL_FROM
 *
 * The key is deterministic per event and the doc is written with create(), so
 * each event notifies once no matter how often it is reported.
 *
 * Leads, bookings and calendar approvals are written to Firestore by the browser,
 * so the browser reports them to POST /api/notify afterwards. That endpoint is
 * public but only ever notifies about a real, recent record it reads itself; the
 * caller supplies an id, never the text.
 */
import type express from "express";
import type { Firestore } from "firebase-admin/firestore";

export type NotificationKind = "lead" | "booking" | "calendar_review" | "proposal_view" | "proposal_comment" | "payment";

export interface StaffNotification {
  key: string;
  kind: NotificationKind;
  title: string;
  body: string;
  /** OS view to open from the bell ("leads", "cms", "calendar"). */
  view: string;
}

const SITE_ORIGIN = "https://noksocial.com";
// Reports older than this are ignored, so old records can't be replayed.
const FRESH_MS = 30 * 60_000;

const list = (v: string | undefined) => (v || "").split(",").map((s) => s.trim()).filter(Boolean);

export function notifyChannels() {
  return {
    telegram: !!process.env.TELEGRAM_BOT_TOKEN && list(process.env.TELEGRAM_CHAT_ID).length > 0,
    email: !!process.env.RESEND_API_KEY && list(process.env.NOTIFY_EMAIL_TO).length > 0,
  };
}

async function sendTelegram(n: StaffNotification) {
  const token = process.env.TELEGRAM_BOT_TOKEN!;
  const text = `<b>${escapeHtml(n.title)}</b>\n${escapeHtml(n.body)}\n\n<a href="${SITE_ORIGIN}/os">Open NOK OS</a>`;
  for (const chatId of list(process.env.TELEGRAM_CHAT_ID)) {
    const resp = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true }),
    });
    if (!resp.ok) throw new Error(`Telegram ${resp.status}: ${(await resp.text()).slice(0, 200)}`);
  }
}

async function sendEmail(n: StaffNotification) {
  const resp = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.NOTIFY_EMAIL_FROM || "NOK OS <onboarding@resend.dev>",
      to: list(process.env.NOTIFY_EMAIL_TO),
      subject: n.title,
      text: `${n.body}\n\nOpen NOK OS: ${SITE_ORIGIN}/os`,
      html: `<p><strong>${escapeHtml(n.title)}</strong></p><p style="white-space:pre-line">${escapeHtml(n.body)}</p><p><a href="${SITE_ORIGIN}/os">Open NOK OS</a></p>`,
    }),
  });
  if (!resp.ok) throw new Error(`Resend ${resp.status}: ${(await resp.text()).slice(0, 200)}`);
}

function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/**
 * Records the notification and pushes it out. Never throws: a notification
 * failure must not break the request that triggered it.
 * Returns false when this event was already notified.
 */
export async function notifyStaff(db: Firestore, n: StaffNotification): Promise<boolean> {
  const ref = db.collection("notifications").doc(n.key.replace(/\//g, "_").slice(0, 400));
  try {
    await ref.create({
      kind: n.kind,
      title: n.title,
      body: n.body,
      view: n.view,
      read: false,
      createdAt: new Date().toISOString(),
    });
  } catch (err: any) {
    if (err?.code === 6 /* ALREADY_EXISTS */) return false;
    console.error("[notify] could not save notification:", err);
    return false;
  }

  const channels = notifyChannels();
  const delivery: Record<string, string> = {};
  await Promise.all([
    channels.telegram && sendTelegram(n).then(() => { delivery.telegram = "sent"; }, (e) => { delivery.telegram = String(e.message || e); }),
    channels.email && sendEmail(n).then(() => { delivery.email = "sent"; }, (e) => { delivery.email = String(e.message || e); }),
  ]);
  for (const [ch, result] of Object.entries(delivery)) {
    if (result !== "sent") console.error(`[notify] ${ch} delivery failed for ${n.key}: ${result}`);
  }
  if (Object.keys(delivery).length) await ref.update({ delivery }).catch(() => {});
  return true;
}

/** Fire-and-forget variant for request handlers. */
export function queueNotify(db: Firestore, n: StaffNotification) {
  notifyStaff(db, n).catch((err) => console.error("[notify]", err));
}

const clip = (v: unknown, max = 300) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const lines = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join("\n");
const isFresh = (ms: number) => Number.isFinite(ms) && Date.now() - ms < FRESH_MS && ms - Date.now() < 5 * 60_000;

// "2026-12-11T14:30" (UTC slot id, which reads as Accra time) → "Fri 11 Dec, 14:30 GMT"
function formatSlot(slot: string) {
  const d = new Date(`${slot}:00Z`);
  if (Number.isNaN(d.getTime())) return slot;
  const day = d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  return `${day}, ${slot.slice(11, 16)} GMT`;
}

const ID_RE = /^[A-Za-z0-9_-]{1,120}$/;

/** Builds the notification for an event the browser reports, from the stored record. */
async function notificationForReport(db: Firestore, event: unknown, id: string): Promise<StaffNotification | null> {
  if (event === "lead") {
    const snap = await db.collection("leads").doc(id).get();
    const d = snap.data();
    if (!d || !isFresh(d.timestamp?.toMillis?.() ?? NaN)) return null;
    const who = clip(d.name, 120) || clip(d.email, 200) || "Someone";
    const isHealthCheck = d.source === "ig-health-check";
    return {
      key: `lead-${id}`,
      kind: "lead",
      title: isHealthCheck ? `New lead: ${who} ran the Instagram health check` : `New lead: ${who}`,
      body: lines(
        clip(d.resourceTitle) && `Wants: ${clip(d.resourceTitle)}`,
        clip(d.businessName) && `Business: ${clip(d.businessName)}`,
        clip(d.email) && `Email: ${clip(d.email)}`,
        isHealthCheck && typeof d.healthCheck?.overall === "number" && `Health score: ${d.healthCheck.overall}/100`,
      ),
      view: "leads",
    };
  }

  if (event === "booking") {
    const snap = await db.collection("discoveryRequests").doc(id).get();
    const d = snap.data();
    const createdMs = Number(id.match(/^call-(\d+)$/)?.[1]);
    if (!d || d.source === "manual" || !isFresh(createdMs)) return null;
    const who = clip(d.name, 120) || "Someone";
    return {
      key: `booking-${id}`,
      kind: "booking",
      title: d.slotStart ? `New discovery call booked: ${who}` : `New discovery request: ${who}`,
      body: lines(
        d.slotStart && `When: ${formatSlot(String(d.slotStart))}`,
        clip(d.businessName) && `Business: ${clip(d.businessName)}`,
        clip(d.serviceTier) && `Interested in: ${clip(d.serviceTier)}`,
        clip(d.email) && `Email: ${clip(d.email)}`,
        clip(d.notes, 600) && `Notes: ${clip(d.notes, 600)}`,
      ),
      view: "cms",
    };
  }

  if (event === "calendar_review") {
    const snap = await db.collection("calendarShareLinks").doc(id).get();
    const d = snap.data();
    const at = clip(d?.lastActionAt, 40);
    if (!d || !at || !isFresh(Date.parse(at))) return null;
    const brand = !d.brandName && d.brandId ? (await db.collection("brands").doc(String(d.brandId)).get()).data() : undefined;
    const brandName = clip(d.brandName, 120) || clip(brand?.name, 120) || "A client";
    const summary = clip(d.lastActionSummary, 400) || "Responded to the content calendar";
    const wantsChanges = /change/i.test(summary);
    return {
      key: `review-${id}-${at}`,
      kind: "calendar_review",
      title: wantsChanges ? `${brandName} requested changes` : `${brandName} responded to their calendar`,
      body: lines(summary, clip(d.periodLabel, 120) && `Calendar: ${clip(d.periodLabel, 120)}`),
      view: "calendar",
    };
  }

  return null;
}

export function mountNotify(
  app: express.Express,
  db: Firestore,
  rateLimit: (limit: number) => express.RequestHandler,
) {
  app.post("/api/notify", rateLimit(20), async (req, res) => {
    const id = req.body?.id;
    if (typeof id !== "string" || !ID_RE.test(id)) return res.status(400).json({ error: "invalid_id" });
    try {
      const n = await notificationForReport(db, req.body?.event, id);
      if (n) await notifyStaff(db, n);
      // Same answer either way: the caller learns nothing about stored records.
      res.json({ ok: true });
    } catch (err) {
      console.error("[notify] report failed:", err);
      res.status(500).json({ error: "notify_failed" });
    }
  });
}

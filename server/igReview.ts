/**
 * Public AI review for the Instagram health check (/ighealthcheck):
 * bio and name field, bio link, and an optional grid screenshot.
 *
 * POST /api/ig-review is public (no login), so it is fenced in:
 *  - per-IP and whole-server daily limits, so strangers can't burn the Gemini quota
 *  - small, validated inputs (bio ≤ 150 chars like Instagram, image ≤ 1.5 MB)
 *  - the link check only fetches public http(s) addresses, re-checked on every
 *    redirect, with a timeout and a size cap (no requests into private networks)
 *
 * The model only judges what it is given. Rewrites may only use facts from the
 * visitor's own bio and "what you sell" line; anything else becomes a [placeholder].
 */
import type express from "express";
import { Type, type GoogleGenAI } from "@google/genai";
import dns from "node:dns/promises";
import net from "node:net";

const MODELS = ["gemini-3.5-flash", "gemini-flash-latest", "gemini-3.1-flash-lite"];

const LIMITS = {
  perIpPerHour: 6,
  perDay: Number(process.env.IG_REVIEW_DAILY_CAP) || 400,
  bio: 150, // Instagram's own bio limit
  name: 64,
  niche: 160,
  url: 500,
  imageBytes: 1_500_000,
  fetchMs: 7000,
  pageBytes: 600_000,
  redirects: 4,
};

/* ------------------------------------------------------------------ */
/* Rate limits (in memory: one Render instance)                         */
/* ------------------------------------------------------------------ */

const ipHits = new Map<string, { count: number; resetAt: number }>();
let day = { key: "", count: 0 };

function rateLimited(req: express.Request): "ip" | "day" | null {
  const now = Date.now();
  const today = new Date().toISOString().slice(0, 10);
  if (day.key !== today) day = { key: today, count: 0 };
  if (day.count >= LIMITS.perDay) return "day";

  const ip = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
  const entry = ipHits.get(ip);
  if (!entry || entry.resetAt < now) {
    ipHits.set(ip, { count: 1, resetAt: now + 3_600_000 });
  } else if (++entry.count > LIMITS.perIpPerHour) {
    return "ip";
  }
  if (ipHits.size > 10_000) for (const [k, v] of ipHits) if (v.resetAt < now) ipHits.delete(k);
  day.count++;
  return null;
}

/* ------------------------------------------------------------------ */
/* Link check                                                           */
/* ------------------------------------------------------------------ */

/** True for loopback, private, link-local, CGNAT, multicast and other non-public addresses. */
export function isPrivateAddress(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19))
    );
  }
  const v6 = ip.toLowerCase();
  if (v6.startsWith("::ffff:")) return isPrivateAddress(v6.slice(7));
  return v6 === "::" || v6 === "::1" || v6.startsWith("fc") || v6.startsWith("fd") || v6.startsWith("fe8") || v6.startsWith("fe9") || v6.startsWith("fea") || v6.startsWith("feb") || v6.startsWith("ff");
}

async function assertPublicUrl(raw: string): Promise<URL> {
  const url = new URL(raw);
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new LinkError("not_web");
  if (url.username || url.password) throw new LinkError("not_web");
  if (url.port && url.port !== "80" && url.port !== "443") throw new LinkError("not_web");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = net.isIP(host) ? [{ address: host }] : await dns.lookup(host, { all: true }).catch(() => []);
  if (addresses.length === 0) throw new LinkError("not_found");
  if (addresses.some((a) => isPrivateAddress(a.address))) throw new LinkError("not_web");
  return url;
}

class LinkError extends Error {
  constructor(public code: "not_web" | "not_found" | "timeout" | "error") {
    super(code);
  }
}

export type LinkProblem = "not_web" | "not_found" | "timeout" | "error" | "http_error" | "wa_number";

/** Plain-words reason, for the model. */
const PROBLEM_TEXT: Record<LinkProblem, string> = {
  not_web: "it isn't a public web address",
  not_found: "the website address doesn't exist",
  timeout: "the page took more than 7 seconds to respond",
  error: "the page couldn't be loaded",
  http_error: "the page returned an error",
  wa_number: "the WhatsApp number isn't in full international format (it must start with the country code, e.g. 233 for Ghana, with no leading 0 or +), so the chat won't open",
};

export interface LinkCheck {
  ok: boolean;
  /** Why it failed, when it did. */
  problem?: LinkProblem;
  status?: number;
  finalUrl?: string;
  https?: boolean;
  redirects?: number;
  loadMs?: number;
  /** Page has a mobile viewport tag. */
  mobileReady?: boolean;
  title?: string;
  description?: string;
  /** Kind of page, from the address: link list, WhatsApp chat, shop, etc. */
  kind?: string;
  /** Ways to act that the page offers, found in its HTML. */
  actions?: string[];
  /** First part of the page's visible text, for the model. */
  text?: string;
}

const KINDS: [RegExp, string][] = [
  [/(^|\.)(wa\.me|api\.whatsapp\.com|whatsapp\.com)$/, "WhatsApp chat"],
  [/(^|\.)(linktr\.ee|beacons\.ai|lnk\.bio|campsite\.bio|bio\.link|linkin\.bio|tap\.bio|komi\.io|stan\.store)$/, "link list"],
  [/(^|\.)(paystack\.com|paystack\.shop|selar\.co|selar\.com|flutterwave\.com|bumpa\.shop|myshopify\.com|shopify\.com|etsy\.com|jumia\.com\.gh)$/, "shop or payment page"],
  [/(^|\.)(calendly\.com|cal\.com|fresha\.com|booksy\.com|setmore\.com|squareup\.com|square\.site|acuityscheduling\.com)$/, "booking page"],
  [/(^|\.)(instagram\.com|facebook\.com|tiktok\.com|youtube\.com|x\.com|twitter\.com)$/, "another social profile"],
  [/(^|\.)(forms\.gle|docs\.google\.com|typeform\.com|tally\.so)$/, "form"],
];

const ACTIONS: [RegExp, string][] = [
  [/wa\.me\/|api\.whatsapp\.com|whatsapp:\/\//i, "WhatsApp"],
  [/\b(add to cart|add to bag|buy now|checkout|shop now)\b/i, "buy"],
  [/\b(book now|book an appointment|book a call|schedule|reserve)\b/i, "book"],
  [/\b(order now|place an order|order here)\b/i, "order"],
  [/href=["']tel:/i, "call"],
  [/href=["']mailto:/i, "email"],
  [/<form\b/i, "form"],
];

const decode = (s: string) =>
  s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, " ");

async function readCapped(res: Response, cap: number): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (size < cap) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.length;
  }
  reader.cancel().catch(() => {});
  return new TextDecoder("utf-8", { fatal: false }).decode(Buffer.concat(chunks));
}

/**
 * For WhatsApp links: the number when it looks like a full international one,
 * "" when it doesn't (or is missing), undefined when it isn't a WhatsApp link.
 * wa.me/message/… short links can't be checked this way and count as fine.
 */
export function whatsAppNumber(raw: string): string | undefined {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return undefined;
  }
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  let phone: string | null = null;
  if (host === "wa.me") {
    if (url.pathname.startsWith("/message/")) return "message-link";
    phone = url.pathname.slice(1);
  } else if (host === "api.whatsapp.com" || host === "whatsapp.com") {
    phone = url.searchParams.get("phone");
  } else {
    return undefined;
  }
  const digits = (phone || "").replace(/[^\d]/g, "");
  // Full international format: country code, no leading 0, 8–15 digits.
  return /^[1-9]\d{7,14}$/.test(digits) ? digits : "";
}

export async function checkLink(raw: string): Promise<LinkCheck> {
  let input = raw.trim();
  if (!/^[a-z]+:\/\//i.test(input)) input = `https://${input}`;
  // WhatsApp chat links: WhatsApp's page says nothing about the business, so
  // check the number's shape instead of fetching it.
  const wa = whatsAppNumber(input);
  if (wa !== undefined) {
    return wa
      ? { ok: true, status: 200, finalUrl: input, https: input.startsWith("https:"), redirects: 0, kind: "WhatsApp chat", actions: ["WhatsApp"], mobileReady: true }
      : { ok: false, problem: "wa_number", finalUrl: input, kind: "WhatsApp chat" };
  }

  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LIMITS.fetchMs);
  try {
    let url = await assertPublicUrl(input);
    let res: Response | null = null;
    let redirects = 0;
    for (;;) {
      res = await fetch(url, {
        redirect: "manual",
        signal: controller.signal,
        headers: {
          // A phone browser, since Instagram visitors are on phones.
          "User-Agent": "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36 NOKSocialHealthCheck",
          Accept: "text/html,application/xhtml+xml",
        },
      });
      const loc = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && loc) {
        if (++redirects > LIMITS.redirects) throw new LinkError("error");
        url = await assertPublicUrl(new URL(loc, url).toString());
        continue;
      }
      break;
    }
    const loadMs = Date.now() - started;
    const base: LinkCheck = {
      ok: res.ok,
      status: res.status,
      finalUrl: url.toString(),
      https: url.protocol === "https:",
      redirects,
      loadMs,
      kind: KINDS.find(([re]) => re.test(url.hostname.toLowerCase()))?.[1],
    };
    if (!res.ok) return { ...base, problem: "http_error" };

    const type = res.headers.get("content-type") || "";
    if (!type.includes("html")) return base;
    const html = await readCapped(res, LIMITS.pageBytes);
    const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
    const desc =
      html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i)?.[1] ||
      html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']*)["']/i)?.[1];
    const text = decode(
      html
        .replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, " ")
        .replace(/<[^>]+>/g, " ")
    )
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 2500);
    return {
      ...base,
      mobileReady: /<meta[^>]+name=["']viewport["']/i.test(html),
      title: title ? decode(title).trim().slice(0, 200) : undefined,
      description: desc ? decode(desc).trim().slice(0, 300) : undefined,
      actions: ACTIONS.filter(([re]) => re.test(html)).map(([, a]) => a),
      text,
    };
  } catch (err: any) {
    if (err instanceof LinkError) return { ok: false, problem: err.code };
    if (err?.name === "AbortError") return { ok: false, problem: "timeout" };
    if (err instanceof TypeError && /Invalid URL/i.test(String(err.message))) return { ok: false, problem: "not_web" };
    return { ok: false, problem: "error" };
  } finally {
    clearTimeout(timer);
  }
}

/* ------------------------------------------------------------------ */
/* Review                                                               */
/* ------------------------------------------------------------------ */

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

const PART = (extra: Record<string, any> = {}) => ({
  type: Type.OBJECT,
  properties: {
    score: { type: Type.INTEGER, description: "0 to 10" },
    verdict: { type: Type.STRING, description: "One plain sentence." },
    strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
    problems: { type: Type.ARRAY, items: { type: Type.STRING } },
    ...extra,
  },
  required: ["score", "verdict", "strengths", "problems", ...Object.keys(extra)],
});

const SCHEMA = {
  type: Type.OBJECT,
  properties: {
    bio: PART({
      rewrites: { type: Type.ARRAY, items: { type: Type.STRING }, description: "Exactly 3 rewritten bios, each 150 characters or fewer." },
      nameSuggestion: { type: Type.STRING, description: "A name field with a search keyword, 30 characters or fewer, or empty if theirs is fine." },
    }),
    link: { ...PART(), nullable: true },
    grid: { ...PART(), nullable: true },
  },
  required: ["bio", "link", "grid"],
};

const RULES = `Rules:
- Judge only what you are given. Never invent facts about the business: no prices, locations, awards, results, years or client names that aren't in the bio or the "what they sell" line.
- If a rewrite needs a fact you don't have, write a short placeholder in square brackets, e.g. [your area].
- Each bio rewrite must be 150 characters or fewer, including emojis and line breaks. Use line breaks (\\n) like real Instagram bios. At most 2 emojis.
- Each rewrite must say what they do and for whom, and end with one clear next step that fits their link.
- Plain, warm British English. No hype words ("elevate", "unlock", "transform", "journey"). No hashtags in the bio.
- Strengths and problems: at most 3 each, one short sentence each, specific to them, not generic advice. Empty array if there are none.
- Scores are 0–10 and honest: 8+ only if there is little to improve.`;

function buildPrompt(input: { name: string; bio: string; niche: string; handle: string }, link: LinkCheck | null, hasGrid: boolean) {
  const lines = [
    "You are reviewing a small business's Instagram profile for a free health check. The owner wants honest, specific feedback.",
    "",
    `Handle: ${input.handle ? "@" + input.handle : "(not given)"}`,
    `Name field: ${input.name || "(not given)"}`,
    `Bio (${[...input.bio].length} characters):\n"""\n${input.bio}\n"""`,
    `What they sell, in their words: ${input.niche || "(not given)"}`,
    "",
  ];
  if (link) {
    lines.push("BIO LINK CHECK (measured by our server, from a phone browser):");
    if (!link.ok) {
      lines.push(`- The link failed: ${PROBLEM_TEXT[link.problem ?? "error"]}${link.status ? ` (HTTP ${link.status})` : ""}.`);
    } else {
      lines.push(
        `- Final address: ${link.finalUrl} (${link.redirects} redirect${link.redirects === 1 ? "" : "s"}, ${link.https ? "https" : "NOT https"})`,
        `- Loaded in ${link.loadMs} ms`,
        `- Kind of page: ${link.kind || "website"}`,
        link.mobileReady === false ? "- No mobile viewport tag: may look tiny on phones." : "",
        `- Title: ${link.title || "(none)"}`,
        `- Description: ${link.description || "(none)"}`,
        `- Ways to act found on the page: ${link.actions?.length ? link.actions.join(", ") : "none found"}`,
        link.text ? `- Start of the page's text:\n"""\n${link.text}\n"""` : "",
      );
    }
    lines.push("Judge the link: does it work, is it quick, and can someone arriving from Instagram on a phone easily do what the bio asks?", "");
  } else {
    lines.push("No bio link was given. Return null for link.", "");
  }
  lines.push(
    hasGrid
      ? "GRID: the attached image is a screenshot of their profile grid. Judge visual consistency (colours, style), whether text on tiles is readable at grid size, whether it's clear what they sell from the grid alone, and variety of content. Don't guess what isn't visible."
      : "No grid screenshot was given. Return null for grid.",
    "",
    RULES,
  );
  return lines.filter((l) => l !== "").join("\n");
}

type Part = { score: number; verdict: string; strengths: string[]; problems: string[] };

function cleanPart(p: any): Part | null {
  if (!p || typeof p !== "object") return null;
  const list = (v: any) => (Array.isArray(v) ? v.filter((x) => typeof x === "string" && x.trim()).map((x: string) => x.trim().slice(0, 240)).slice(0, 3) : []);
  return {
    score: Math.max(0, Math.min(10, Math.round(Number(p.score) || 0))),
    verdict: String(p.verdict || "").trim().slice(0, 300),
    strengths: list(p.strengths),
    problems: list(p.problems),
  };
}

/** The model's link verdict, held to what our own check measured: a broken link can't score well. */
function linkPart(part: Part | null, link: LinkCheck): Part {
  const p = part ?? { score: link.ok ? 5 : 0, verdict: "", strengths: [], problems: [] };
  return link.ok ? p : { ...p, score: Math.min(p.score, 2), strengths: [] };
}

export function mountIgReview(app: express.Express, ai: GoogleGenAI) {
  app.post("/api/ig-review", async (req, res) => {
    const body = req.body || {};
    const bio = str(body.bio, LIMITS.bio + 20);
    if (!bio) return res.status(400).json({ error: "missing_bio" });
    if ([...bio].length > LIMITS.bio) return res.status(400).json({ error: "bio_too_long" });

    let image: { mimeType: string; data: string } | null = null;
    if (body.image) {
      const m = typeof body.image === "string" && body.image.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
      if (!m || (m[2].length * 3) / 4 > LIMITS.imageBytes) return res.status(400).json({ error: "bad_image" });
      image = { mimeType: m[1], data: m[2] };
    }

    if (!process.env.GEMINI_API_KEY) return res.status(503).json({ error: "ai_unavailable" });
    const limited = rateLimited(req);
    if (limited) return res.status(429).json({ error: limited === "ip" ? "too_many_requests" : "daily_limit" });

    const input = {
      handle: str(body.handle, 40).replace(/^@+/, ""),
      name: str(body.name, LIMITS.name),
      bio,
      niche: str(body.niche, LIMITS.niche),
    };
    const linkRaw = str(body.link, LIMITS.url);

    try {
      const link = linkRaw ? await checkLink(linkRaw) : null;
      const prompt = buildPrompt(input, link, !!image);
      const contents = image ? [{ role: "user", parts: [{ text: prompt }, { inlineData: image }] }] : prompt;

      let response: any = null;
      let lastError: unknown = null;
      for (const model of MODELS) {
        try {
          response = await ai.models.generateContent({
            model,
            contents,
            config: { responseMimeType: "application/json", responseSchema: SCHEMA, temperature: 0.4 },
          });
          break;
        } catch (err) {
          lastError = err;
        }
      }
      if (!response) throw lastError || new Error("no_model");

      const raw = JSON.parse(response.text || "{}");
      const bioPart = cleanPart(raw.bio);
      if (!bioPart) throw new Error("bad_model_output");
      const rewrites: string[] = (Array.isArray(raw.bio?.rewrites) ? raw.bio.rewrites : [])
        .filter((r: unknown) => typeof r === "string")
        .map((r: string) => r.replace(/\\n/g, "\n").trim())
        .filter((r: string) => r && [...r].length <= LIMITS.bio)
        .slice(0, 3);
      const nameSuggestion = typeof raw.bio?.nameSuggestion === "string" ? raw.bio.nameSuggestion.trim().slice(0, 30) : "";

      // The link facts come from our own check, not the model.
      const linkFacts = link
        ? { ok: link.ok, problem: link.problem, status: link.status, finalUrl: link.finalUrl, https: link.https, redirects: link.redirects, loadMs: link.loadMs, mobileReady: link.mobileReady, kind: link.kind, actions: link.actions }
        : null;

      res.json({
        bio: { ...bioPart, rewrites, nameSuggestion: nameSuggestion && nameSuggestion !== input.name ? nameSuggestion : "" },
        link: link ? { ...linkPart(cleanPart(raw.link), link), facts: linkFacts } : null,
        grid: image ? cleanPart(raw.grid) : null,
      });
    } catch (err: any) {
      console.error("[ig-review] failed:", err?.message || err);
      res.status(502).json({ error: "review_failed" });
    }
  });
}

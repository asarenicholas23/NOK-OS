/**
 * Instagram health check: pure scoring logic for the public /ighealthcheck tool.
 *
 * Two inputs, both from the visitor:
 *  - answers to a short profile checklist (always)
 *  - posts from their Meta Business Suite export (optional), already run
 *    through cleanAndNormalizeData in the browser. Nothing here touches the network.
 *
 * Every number is computed from what the visitor gave us. The engagement and
 * save/share bands are rough guides, not industry benchmarks, and the page says so.
 * Copy (questions, fix wording) lives in content/siteContent.ts; this file only
 * returns ids and figures.
 */
import type { RawAnalyticsRow } from "./firebase";

export type Answer = "yes" | "partly" | "no";
export type Frequency = "3plus" | "1to2" | "monthly" | "rarely";
export type AreaId = "profile" | "consistency" | "engagement" | "shareability";

/** Profile checklist questions, with how much each counts towards the profile score. */
export const PROFILE_QUESTIONS = [
  { id: "bio_what", weight: 2 },
  { id: "bio_cta", weight: 1.5 },
  { id: "link", weight: 1.5 },
  { id: "name_keyword", weight: 1 },
  { id: "photo", weight: 1 },
  { id: "highlights", weight: 1 },
  { id: "pinned", weight: 1 },
  { id: "pro_account", weight: 1 },
] as const;
export type ProfileQuestionId = (typeof PROFILE_QUESTIONS)[number]["id"];

/** A post as the cleaner returns it with keepFullText on. */
export type Post = RawAnalyticsRow & { datePosted?: string; caption?: string; hashtags?: string; fullText?: string; durationSec?: number };

export const MIN_POSTS = 5;

const AREA_WEIGHT: Record<AreaId, number> = { profile: 30, consistency: 25, engagement: 30, shareability: 15 };
const ANSWER_VALUE: Record<Answer, number> = { yes: 1, partly: 0.5, no: 0 };
const FREQUENCY_SCORE: Record<Frequency, number> = { "3plus": 100, "1to2": 75, monthly: 40, rarely: 15 };

export interface AreaScore {
  id: AreaId;
  /** 0–100, or null when there isn't enough data to score it. */
  score: number | null;
  /** Where the score came from. */
  basis: "answers" | "data" | "self-reported" | "none";
}

export interface FormatStat {
  format: string;
  posts: number;
  medianReach: number;
  /** Median of each post's engagement ÷ reach, as a percentage. */
  medianEngagementRate: number;
  /** Median of each post's saves ÷ reach, as a percentage. */
  medianSaveRate: number;
}

export type PatternId = "question" | "cta" | "save_cta" | "long_caption" | "many_hashtags" | "mentions" | "short_reels" | "format_saves";
export type PatternMetric = "comments" | "engagement" | "saves" | "reach";

/**
 * Something the visitor's posts that do X have in common, compared with their
 * posts that don't. Only kept when both groups have enough posts and the gap is clear.
 */
export interface Pattern {
  id: PatternId;
  metric: PatternMetric;
  /** "With" group's typical value ÷ the "without" group's. Above 1: doing it goes with more. */
  ratio: number;
  withCount: number;
  withoutCount: number;
  /** Caption length threshold (characters), reel length (seconds) or format name, where the pattern has one. */
  param?: number | string;
}

export interface DayStat {
  day: string;
  posts: number;
  medianReach: number;
}

export interface TopPost {
  title: string;
  format: string;
  date: string;
  reach: number;
  engagementRate: number;
}

export type Fix =
  | { id: `profile.${ProfileQuestionId}`; priority: number; answer: Answer }
  | { id: "consistency.frequency"; priority: number; perWeek: number | null }
  | { id: "consistency.gap"; priority: number; days: number }
  | { id: "engagement.low"; priority: number; rate: number }
  | { id: "shareability.low"; priority: number; rate: number }
  | { id: "content.format"; priority: number; best: string; other: string; times: number }
  | { id: "content.trend"; priority: number; change: number }
  | { id: "data.upload"; priority: number }
  | { id: "pattern.more" | "pattern.less"; priority: number; pattern: Pattern };

export interface DataSummary {
  posts: number;
  /** Posts with a reach figure, used for the rates. */
  postsWithReach: number;
  /** Rates use views instead of reach (the export had no reach column). */
  usedViews: boolean;
  firstDate: string | null;
  lastDate: string | null;
  postsPerWeek: number | null;
  longestGapDays: number | null;
  medianReach: number;
  medianEngagementRate: number | null;
  medianSaveShareRate: number | null;
  formats: FormatStat[];
  days: DayStat[];
  topPosts: TopPost[];
  /** Change in median engagement rate, later half vs earlier half, as a percentage. */
  trendChange: number | null;
  /** What the visitor's stronger posts have in common, strongest first. */
  patterns: Pattern[];
  notes: DataNote[];
}

export type DataNote = "few_posts" | "no_dates" | "no_reach" | "short_period";

export interface HealthResult {
  overall: number;
  areas: AreaScore[];
  fixes: Fix[];
  data: DataSummary | null;
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

export const median = (values: number[]): number => {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

/** Straight-line interpolation through (x, score) points, clamped to the ends. */
const scale = (x: number, points: [number, number][]): number => {
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i];
    if (x <= x1) {
      const [x0, y0] = points[i - 1];
      return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
    }
  }
  return points[points.length - 1][1];
};

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
const round1 = (n: number) => Math.round(n * 10) / 10;
const DAY_MS = 86_400_000;

/** Engagement rate bands (median per-post engagement ÷ reach, %). Rough guide. */
const ENGAGEMENT_BANDS: [number, number][] = [[0, 0], [1, 30], [3, 60], [6, 90], [8, 100]];
/** Saves + shares ÷ reach bands (%). Rough guide. */
const SAVE_SHARE_BANDS: [number, number][] = [[0, 0], [0.2, 30], [0.5, 55], [1, 80], [2, 100]];

export const scoreLabel = (score: number): "strong" | "good" | "work" | "weak" =>
  score >= 80 ? "strong" : score >= 60 ? "good" : score >= 40 ? "work" : "weak";

/* ------------------------------------------------------------------ */
/* Patterns: compare the visitor's own posts with each other            */
/* ------------------------------------------------------------------ */

/** Fewest posts in each group before a comparison counts. */
export const MIN_GROUP = 3;
/** Fewest posts (with reach) before we look for patterns at all. */
export const MIN_PATTERN_POSTS = 8;
/** How far apart the groups must be: with ÷ without at or above this, or at or below its inverse. */
const CLEAR_GAP = 1.25;

const CTA_RE =
  /\b(link in (?:our |my |the )?bio|dm (?:us|me)|send (?:us )?a (?:dm|message)|whatsapp|book (?:now|today|yours|your|a|an)|order (?:now|today|yours|your)|shop (?:now|today)|buy (?:now|today)|call (?:us|now)|sign up|register (?:now|today|here)|visit (?:us|our)|click|tap the link|comment (?:below|[a-z]+ below)|tag (?:a|your|someone)|share (?:this|with)|save (?:this|it|for later)|follow (?:us|for))\b/i;
const SAVE_CTA_RE = /\b(save (?:this|it|for later|the post)|bookmark)\b/i;
const QUESTION_RE = /[\p{L}\p{N})"'’]\?/u;
const HASHTAG_RE = /#[\p{L}\p{N}_]+/gu;
const MENTION_RE = /(^|\s)@[A-Za-z0-9._]{2,}/;

/** The post's caption text (empty when the export has none), plus a separate hashtags column if there is one. */
const postText = (p: Post) => {
  const text = p.fullText || p.caption || "";
  // Some exports keep hashtags in their own column.
  return p.hashtags && !text.includes(p.hashtags) ? `${text} ${p.hashtags}` : text;
};

/**
 * Compares the visitor's posts that do something with the ones that don't.
 * `base` is reach (or views when the export has no reach).
 */
export function findPatterns(rated: Post[], base: (p: Post) => number): Pattern[] {
  if (rated.length < MIN_PATTERN_POSTS) return [];

  const value: Record<PatternMetric, (p: Post) => number> = {
    comments: (p) => ((p.comments ?? 0) / base(p)) * 100,
    engagement: (p) => (p.engagement / base(p)) * 100,
    saves: (p) => ((p.saves ?? 0) / base(p)) * 100,
    reach: (p) => base(p),
  };

  // Typical value of a group: the median, or the mean when the median is 0
  // (comments and saves are often 0 on most posts, which would hide any gap).
  const typical = (ps: Post[], metric: PatternMetric) => {
    const vals = ps.map(value[metric]);
    const m = median(vals);
    return m > 0 ? m : vals.reduce((a, b) => a + b, 0) / vals.length;
  };

  const out: Pattern[] = [];
  const compare = (id: PatternId, metric: PatternMetric, pool: Post[], test: (p: Post) => boolean, param?: number | string) => {
    const yes = pool.filter(test);
    const no = pool.filter((p) => !test(p));
    if (yes.length < MIN_GROUP || no.length < MIN_GROUP) return;
    const a = typical(yes, metric);
    const b = typical(no, metric);
    if (a <= 0 || b <= 0) return;
    const ratio = a / b;
    if (ratio >= CLEAR_GAP || ratio <= 1 / CLEAR_GAP) {
      out.push({ id, metric, ratio: Math.round(ratio * 100) / 100, withCount: yes.length, withoutCount: no.length, ...(param !== undefined ? { param } : {}) });
    }
  };

  // Caption patterns only when most posts came with their caption text.
  const withText = rated.filter((p) => postText(p).trim().length > 0);
  if (withText.length >= rated.length * 0.6) {
    const pool = withText;
    // A "?" right after a word: badly encoded exports turn emojis into stray "?".
    compare("question", "comments", pool, (p) => QUESTION_RE.test(postText(p)));
    compare("cta", "engagement", pool, (p) => CTA_RE.test(postText(p)));
    compare("save_cta", "saves", pool, (p) => SAVE_CTA_RE.test(postText(p)));
    compare("many_hashtags", "reach", pool, (p) => (postText(p).match(HASHTAG_RE)?.length ?? 0) > 5);
    compare("mentions", "reach", pool, (p) => MENTION_RE.test(postText(p)));

    // Long vs short captions, split at a round number near their median length.
    const len = (p: Post) => postText(p).replace(HASHTAG_RE, "").trim().length;
    const mid = median(pool.map(len));
    const cut = mid >= 300 ? Math.round(mid / 100) * 100 : Math.max(50, Math.round(mid / 50) * 50);
    compare("long_caption", "engagement", pool, (p) => len(p) > cut, cut);
  }

  // Short vs longer reels, when the export has durations.
  const reels = rated.filter((p) => p.type === "Video" && (p.durationSec ?? 0) > 0);
  for (const secs of [15, 30]) {
    const short = reels.filter((p) => (p.durationSec as number) <= secs).length;
    if (short >= MIN_GROUP && reels.length - short >= MIN_GROUP) {
      compare("short_reels", "reach", reels, (p) => (p.durationSec as number) <= secs, secs);
      break;
    }
  }

  // The format that gets saved most, vs everything else.
  const byFormat = new Map<string, Post[]>();
  rated.forEach((p) => byFormat.set(p.type, [...(byFormat.get(p.type) ?? []), p]));
  const formats = [...byFormat.entries()].filter(([, ps]) => ps.length >= MIN_GROUP);
  if (formats.length >= 2) {
    const [best] = formats.sort((x, y) => typical(y[1], "saves") - typical(x[1], "saves"))[0];
    const before = out.length;
    compare("format_saves", "saves", rated, (p) => p.type === best, best);
    // Only worth saying when the best format is ahead, not behind.
    if (out.length > before && out[out.length - 1].ratio < 1) out.pop();
  }

  // Strongest gap first, either direction.
  return out.sort((x, y) => Math.abs(Math.log(y.ratio)) - Math.abs(Math.log(x.ratio)));
}

/* ------------------------------------------------------------------ */
/* Data analysis                                                       */
/* ------------------------------------------------------------------ */

/** Figures from the visitor's own posts. Returns null when there are none. */
export function analysePosts(posts: Post[]): DataSummary | null {
  if (posts.length === 0) return null;
  const notes: DataNote[] = [];

  // Rates use reach where the export has it; otherwise views.
  const withReach = posts.filter((p) => (p.reach ?? 0) > 0);
  const usedViews = withReach.length === 0;
  const base = (p: Post) => (usedViews ? p.impressions : p.reach ?? 0);
  const rated = usedViews ? posts.filter((p) => p.impressions > 0) : withReach;
  if (usedViews) notes.push("no_reach");

  const engRate = (p: Post) => (p.engagement / base(p)) * 100;
  const saveShareRate = (p: Post) => (((p.saves ?? 0) + (p.shares ?? 0)) / base(p)) * 100;

  const enough = rated.length >= MIN_POSTS;
  if (!enough) notes.push("few_posts");

  // Dates
  const dated = posts
    .filter((p) => p.datePosted)
    .map((p) => ({ p, t: Date.parse(p.datePosted as string) }))
    .filter((d) => !isNaN(d.t))
    .sort((a, b) => a.t - b.t);
  let firstDate: string | null = null;
  let lastDate: string | null = null;
  let postsPerWeek: number | null = null;
  let longestGapDays: number | null = null;
  if (dated.length >= 2) {
    firstDate = dated[0].p.datePosted as string;
    lastDate = dated[dated.length - 1].p.datePosted as string;
    const spanDays = (dated[dated.length - 1].t - dated[0].t) / DAY_MS + 1;
    if (spanDays < 14) notes.push("short_period");
    postsPerWeek = round1(dated.length / Math.max(spanDays / 7, 1));
    let gap = 0;
    for (let i = 1; i < dated.length; i++) gap = Math.max(gap, (dated[i].t - dated[i - 1].t) / DAY_MS);
    longestGapDays = Math.round(gap);
  } else {
    notes.push("no_dates");
  }

  // By format
  const byFormat = new Map<string, Post[]>();
  rated.forEach((p) => byFormat.set(p.type, [...(byFormat.get(p.type) ?? []), p]));
  const formats: FormatStat[] = [...byFormat.entries()]
    .map(([format, ps]) => ({
      format,
      posts: ps.length,
      medianReach: Math.round(median(ps.map(base))),
      medianEngagementRate: round1(median(ps.map(engRate))),
      medianSaveRate: round1(median(ps.map((p) => ((p.saves ?? 0) / base(p)) * 100))),
    }))
    .sort((a, b) => b.medianEngagementRate - a.medianEngagementRate);

  // By weekday: only posts with a real date (the cleaner guesses a day otherwise).
  const byDay = new Map<string, Post[]>();
  dated.forEach(({ p }) => {
    if (base(p) > 0) byDay.set(p.dayOfWeek, [...(byDay.get(p.dayOfWeek) ?? []), p]);
  });
  const days: DayStat[] = [...byDay.entries()]
    .filter(([, ps]) => ps.length >= 2)
    .map(([day, ps]) => ({ day, posts: ps.length, medianReach: Math.round(median(ps.map(base))) }))
    .sort((a, b) => b.medianReach - a.medianReach);

  // Top posts. Posts far below typical reach are left out: their rates are noise.
  const medReach = median(rated.map(base));
  const topPosts: TopPost[] = rated
    .filter((p) => base(p) >= medReach * 0.25)
    .sort((a, b) => engRate(b) - engRate(a))
    .slice(0, 3)
    .map((p) => ({
      title: p.title,
      format: p.type,
      date: p.datePosted ?? "",
      reach: base(p),
      engagementRate: round1(engRate(p)),
    }));

  // Trend: later half vs earlier half, by date.
  let trendChange: number | null = null;
  const datedRated = dated.map((d) => d.p).filter((p) => base(p) > 0);
  if (datedRated.length >= 8) {
    const half = Math.floor(datedRated.length / 2);
    const early = median(datedRated.slice(0, half).map(engRate));
    const late = median(datedRated.slice(datedRated.length - half).map(engRate));
    if (early > 0) trendChange = Math.round(((late - early) / early) * 100);
  }

  return {
    posts: posts.length,
    postsWithReach: rated.length,
    usedViews,
    firstDate,
    lastDate,
    postsPerWeek,
    longestGapDays,
    medianReach: Math.round(medReach),
    medianEngagementRate: enough ? round1(median(rated.map(engRate))) : null,
    medianSaveShareRate: enough ? round1(median(rated.map(saveShareRate))) : null,
    formats,
    days,
    topPosts,
    trendChange,
    patterns: findPatterns(rated, base),
    notes,
  };
}

/* ------------------------------------------------------------------ */
/* Scoring                                                             */
/* ------------------------------------------------------------------ */

export interface HealthInput {
  answers: Partial<Record<ProfileQuestionId, Answer>>;
  frequency?: Frequency;
  posts?: Post[];
}

export function scoreHealth({ answers, frequency, posts = [] }: HealthInput): HealthResult {
  const data = analysePosts(posts);
  const fixes: Fix[] = [];

  // Profile
  let got = 0;
  let max = 0;
  for (const q of PROFILE_QUESTIONS) {
    const a = answers[q.id];
    if (!a) continue;
    max += q.weight;
    got += q.weight * ANSWER_VALUE[a];
    if (a !== "yes") fixes.push({ id: `profile.${q.id}`, answer: a, priority: (1 - ANSWER_VALUE[a]) * q.weight * 30 });
  }
  const profile: AreaScore = { id: "profile", score: max ? clamp((got / max) * 100) : null, basis: max ? "answers" : "none" };

  // Consistency: from dated posts if we have them, else what the visitor told us.
  let consistency: AreaScore = { id: "consistency", score: null, basis: "none" };
  if (data?.postsPerWeek != null && !data.notes.includes("short_period")) {
    let s = scale(data.postsPerWeek, [[0, 10], [0.5, 40], [1, 65], [2, 85], [3, 100]]);
    const gap = data.longestGapDays ?? 0;
    if (gap > 30) s -= 20;
    else if (gap > 14) s -= 10;
    consistency = { id: "consistency", score: clamp(s), basis: "data" };
    if (gap > 14) fixes.push({ id: "consistency.gap", days: gap, priority: gap > 30 ? 30 : 18 });
  } else if (frequency) {
    consistency = { id: "consistency", score: FREQUENCY_SCORE[frequency], basis: "self-reported" };
  }
  if (consistency.score != null && consistency.score < 70) {
    fixes.push({ id: "consistency.frequency", perWeek: consistency.basis === "data" ? data!.postsPerWeek : null, priority: (100 - consistency.score) * 0.6 });
  }

  // Engagement and shareability: data only.
  let engagement: AreaScore = { id: "engagement", score: null, basis: "none" };
  let shareability: AreaScore = { id: "shareability", score: null, basis: "none" };
  if (data?.medianEngagementRate != null) {
    engagement = { id: "engagement", score: clamp(scale(data.medianEngagementRate, ENGAGEMENT_BANDS)), basis: "data" };
    if (engagement.score! < 60) fixes.push({ id: "engagement.low", rate: data.medianEngagementRate, priority: (100 - engagement.score!) * 0.6 });
  }
  if (data?.medianSaveShareRate != null) {
    shareability = { id: "shareability", score: clamp(scale(data.medianSaveShareRate, SAVE_SHARE_BANDS)), basis: "data" };
    if (shareability.score! < 55) fixes.push({ id: "shareability.low", rate: data.medianSaveShareRate, priority: (100 - shareability.score!) * 0.45 });
  }

  // Content: lean into the format that works, if one clearly does.
  if (data) {
    const solid = data.formats.filter((f) => f.posts >= 3);
    if (solid.length >= 2) {
      const [best, ...rest] = solid;
      const restRate = median(rest.map((f) => f.medianEngagementRate));
      const share = best.posts / data.postsWithReach;
      if (restRate > 0 && best.medianEngagementRate >= restRate * 1.3 && share < 0.5) {
        const other = rest.reduce((a, b) => (b.posts > a.posts ? b : a));
        fixes.push({ id: "content.format", best: best.format, other: other.format, times: round1(best.medianEngagementRate / restRate), priority: 35 });
      }
    }
    // Patterns worth acting on: a habit that goes with better results but that
    // most posts don't have yet, or one most posts have that goes with worse.
    // Two at most, so they don't crowd out everything else.
    data.patterns
      .filter((pt) => pt.id !== "format_saves")
      .map((pt) => {
        const share = pt.withCount / (pt.withCount + pt.withoutCount);
        if (pt.ratio > 1 && share < 0.5) return { id: "pattern.more" as const, pattern: pt };
        if (pt.ratio < 1 && share > 0.5) return { id: "pattern.less" as const, pattern: pt };
        return null;
      })
      .filter((f): f is { id: "pattern.more" | "pattern.less"; pattern: Pattern } => f !== null)
      .slice(0, 2)
      .forEach((f) => fixes.push({ ...f, priority: 22 + Math.min(Math.abs(Math.log(f.pattern.ratio)) * 18, 18) }));
    if (data.trendChange != null && data.trendChange <= -20) {
      fixes.push({ id: "content.trend", change: data.trendChange, priority: 25 });
    }
  } else {
    fixes.push({ id: "data.upload", priority: 20 });
  }

  const areas = [profile, consistency, engagement, shareability];
  const scored = areas.filter((a) => a.score != null);
  const totalWeight = scored.reduce((s, a) => s + AREA_WEIGHT[a.id], 0);
  const overall = totalWeight ? clamp(scored.reduce((s, a) => s + a.score! * AREA_WEIGHT[a.id], 0) / totalWeight) : 0;

  fixes.sort((a, b) => b.priority - a.priority);
  return { overall, areas, fixes, data };
}

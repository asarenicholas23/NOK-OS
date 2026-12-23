import React, { useMemo, useRef, useState } from "react";
import { Check, CheckCircle2, Copy, FileUp, ImageUp, Lightbulb, Loader2, Lock, Printer, RotateCcw, ShieldCheck, Sparkles, X } from "lucide-react";
import { loadFirebase } from "../lib/loadFirebase";
import { API_BASE_URL } from "../lib/apiOrigin";
import { crumbs, freeTools, igHealthCheck as t, igFormatName, igPatternSentence } from "../content/siteContent";
import {
  MIN_PATTERN_POSTS,
  PROFILE_QUESTIONS,
  scoreHealth,
  scoreLabel,
  type Answer,
  type AreaScore,
  type DataSummary,
  type Fix,
  type Frequency,
  type HealthResult,
  type Pattern,
  type Post,
  type ProfileQuestionId,
} from "../lib/igHealth";
import { SEO } from "./SEO";
import { ogImage } from "../lib/seo";
import { Breadcrumbs, Container, CtaBlock, PageHero, PillButton, Reveal, SiteShell } from "./site";
import { reportEvent } from "../lib/reportEvent";

const inputCls =
  "w-full rounded-2xl bg-site-paper px-4 py-3 text-base text-site-graphite placeholder:text-site-slate/70 outline-none focus-visible:ring-2 focus-visible:ring-site-cyanotype";
const labelCls = "mb-1.5 block text-[15px] font-medium text-site-ink";
const stepTag = "font-mono text-xs text-site-cyanotype";
const cardCls = "rounded-card bg-white p-6 sm:p-9";

const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : null;
const fmtNum = (n: number) => n.toLocaleString("en-GB");
const fmtPct = (n: number) => `${n.toLocaleString("en-GB", { maximumFractionDigits: 1 })}%`;

const LABEL_COLOUR: Record<ReturnType<typeof scoreLabel>, string> = {
  strong: "bg-[#DCEFE3] text-[#1E5B36]",
  good: "bg-[#E4ECF7] text-site-cyanotype",
  work: "bg-[#FBEBD0] text-[#7A4B0B]",
  weak: "bg-[#FBE1DE] text-[#8F1E14]",
};

/** Copy for one fix. */
function fixCopy(f: Fix): { title: string; body: string } {
  switch (f.id) {
    case "consistency.frequency": return t.fixes[f.id](f.perWeek);
    case "consistency.gap": return t.fixes[f.id](f.days);
    case "engagement.low": return t.fixes[f.id](f.rate);
    case "shareability.low": return t.fixes[f.id](f.rate);
    case "content.format": return t.fixes[f.id](f.best, f.other, f.times);
    case "content.trend": return t.fixes[f.id](f.change);
    case "pattern.more":
    case "pattern.less": return t.fixes[f.id](f.pattern);
    default: return t.fixes[f.id]();
  }
}

/* ------------------------------------------------------------------ */
/* Step 1: profile checklist                                           */
/* ------------------------------------------------------------------ */

const Choice: React.FC<{ name: string; value: string; checked: boolean; onChange: () => void; children: React.ReactNode }> = ({
  name, value, checked, onChange, children,
}) => (
  <label
    className={`cursor-pointer rounded-full px-4 py-2 text-[15px] font-semibold transition-colors duration-300 ease-soft has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-site-cyanotype ${
      checked ? "bg-site-ink text-site-paper" : "bg-site-paper text-site-ink hover:bg-[#ece6d8]"
    }`}
  >
    <input type="radio" name={name} value={value} checked={checked} onChange={onChange} className="sr-only" />
    {children}
  </label>
);

/* ------------------------------------------------------------------ */
/* Step 2: upload                                                       */
/* ------------------------------------------------------------------ */

const Upload: React.FC<{ posts: Post[] | null; onPosts: (p: Post[] | null) => void }> = ({ posts, onPosts }) => {
  const u = t.upload;
  const inputRef = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setReading(true);
    setError("");
    try {
      // The cleaner (and ExcelJS for .xlsx) only load once someone picks a file.
      const { cleanAndNormalizeData, excelToCSV } = await import("../utils/dataCleaner");
      const isExcel = /\.xlsx$/i.test(file.name);
      const text = isExcel ? await excelToCSV(await file.arrayBuffer()) : await file.text();
      // "instagram" in the name makes Instagram the default platform for rows with no permalink.
      const rows = cleanAndNormalizeData(text, `instagram-${isExcel ? "export.csv" : file.name}`, "public", { keepFullText: true }) as Post[];
      const ig = rows.filter((r) => r.platform === "Instagram");
      if (ig.length === 0) {
        setError(u.noInstagram);
        onPosts(null);
      } else {
        onPosts(ig);
      }
    } catch (err) {
      console.error("Couldn't read analytics file:", err);
      setError(u.error);
      onPosts(null);
    } finally {
      setReading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const dates = useMemo(() => {
    const d = (posts ?? []).map((p) => p.datePosted).filter(Boolean).sort() as string[];
    return { from: fmtDate(d[0] ?? null), to: fmtDate(d[d.length - 1] ?? null) };
  }, [posts]);

  return (
    <section aria-labelledby="ig-upload" className={cardCls}>
      <p className={stepTag}>{u.step}</p>
      <h2 id="ig-upload" className="mt-1 text-2xl font-semibold leading-tight text-site-ink">{u.title}</h2>
      <p className="mt-1.5 text-base leading-normal text-site-slate">{u.body}</p>

      <div className="mt-5 rounded-frame bg-site-paper p-4 sm:p-5">
        <h3 className="text-[15px] font-semibold text-site-ink">{u.howTitle}</h3>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-[15px] leading-snug text-site-slate">
          {u.how.map((s) => <li key={s}>{s}</li>)}
        </ol>
      </div>

      <input
        ref={inputRef}
        id="ig-file"
        type="file"
        accept=".csv,.xlsx,text/csv"
        className="sr-only"
        onChange={(e) => onFile(e.target.files?.[0])}
      />
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <PillButton variant={posts ? "soft" : "dark"} onClick={() => inputRef.current?.click()} disabled={reading} className={posts ? "bg-site-paper! hover:bg-[#ece6d8]!" : ""}>
          {reading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <FileUp className="h-4 w-4" aria-hidden="true" />}
          {reading ? u.reading : posts ? u.replace : u.choose}
        </PillButton>
        {posts && (
          <button type="button" onClick={() => onPosts(null)} className="inline-flex items-center gap-1 rounded-sm text-[15px] font-semibold text-site-slate hover:text-site-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-site-cyanotype">
            <X className="h-4 w-4" aria-hidden="true" />
            {u.remove}
          </button>
        )}
      </div>
      <div aria-live="polite">
        {posts && (
          <p className="mt-3 flex items-center gap-2 text-[15px] font-medium text-site-ink">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-site-cyanotype" aria-hidden="true" />
            {u.loaded(posts.length, dates.from, dates.to)}
          </p>
        )}
        {error && <p role="alert" className="mt-3 text-[15px] text-[#B42318]">{error}</p>}
      </div>
      <p className="mt-4 flex gap-2 text-[14px] leading-snug text-site-slate">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-site-cyanotype" aria-hidden="true" />
        {u.privacy}
      </p>
    </section>
  );
};

/* ------------------------------------------------------------------ */
/* Step 3: bio, link and grid (AI review)                               */
/* ------------------------------------------------------------------ */

interface ReviewPart {
  score: number;
  verdict: string;
  strengths: string[];
  problems: string[];
}
interface LinkFacts {
  ok: boolean;
  problem?: string;
  loadMs?: number;
  redirects?: number;
  https?: boolean;
  mobileReady?: boolean;
  kind?: string;
  actions?: string[];
}
interface AiReview {
  bio: ReviewPart & { rewrites: string[]; nameSuggestion: string };
  link: (ReviewPart & { facts: LinkFacts }) | null;
  grid: ReviewPart | null;
}
type ReviewState = { status: "idle" } | { status: "loading" } | { status: "done"; data: AiReview } | { status: "error"; code: string };

interface ProfileText {
  name: string;
  bio: string;
  link: string;
  niche: string;
  /** Grid screenshot as a JPEG data URL, already shrunk. */
  image: string | null;
}

const charCount = (s: string) => [...s].length;

/** Shrinks a screenshot to at most 1080px wide (and 2400px tall) as a JPEG data URL. */
async function shrinkImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1080 / bitmap.width, 2400 / bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.8);
}

const ProfileTextStep: React.FC<{ value: ProfileText; onChange: (v: ProfileText) => void }> = ({ value, onChange }) => {
  const r = t.review;
  const fileRef = useRef<HTMLInputElement>(null);
  const [imgError, setImgError] = useState("");
  const set = (patch: Partial<ProfileText>) => onChange({ ...value, ...patch });
  const bioLen = charCount(value.bio);

  const onImage = async (file: File | undefined) => {
    if (!file) return;
    setImgError("");
    try {
      set({ image: await shrinkImage(file) });
    } catch (err) {
      console.error("Couldn't read screenshot:", err);
      setImgError(r.gridError);
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <section aria-labelledby="ig-review-step" className={cardCls}>
      <p className={stepTag}>{r.step}</p>
      <h2 id="ig-review-step" className="mt-1 text-2xl font-semibold leading-tight text-site-ink">{r.title}</h2>
      <p className="mt-1.5 text-base leading-normal text-site-slate">{r.body}</p>

      <div className="mt-5 space-y-4">
        <div>
          <label htmlFor="ig-name" className={labelCls}>{r.name}</label>
          <input id="ig-name" type="text" maxLength={64} autoComplete="off" placeholder={r.namePlaceholder} value={value.name} onChange={(e) => set({ name: e.target.value })} className={inputCls} />
        </div>
        <div>
          <div className="flex items-baseline justify-between">
            <label htmlFor="ig-bio" className={labelCls}>{r.bio}</label>
            <span className={`text-[13px] tabular-nums ${bioLen > 150 ? "font-semibold text-[#B42318]" : "text-site-slate"}`}>{r.bioCount(bioLen)}</span>
          </div>
          <textarea id="ig-bio" rows={4} placeholder={r.bioPlaceholder} value={value.bio} onChange={(e) => set({ bio: e.target.value })} className={`${inputCls} resize-y`} aria-invalid={bioLen > 150} />
        </div>
        <div>
          <label htmlFor="ig-link" className={labelCls}>{r.link}</label>
          <input id="ig-link" type="text" inputMode="url" autoComplete="off" placeholder={r.linkPlaceholder} value={value.link} onChange={(e) => set({ link: e.target.value })} className={inputCls} />
        </div>
        <div>
          <label htmlFor="ig-niche" className={labelCls}>{r.niche}</label>
          <input id="ig-niche" type="text" maxLength={160} autoComplete="off" placeholder={r.nichePlaceholder} value={value.niche} onChange={(e) => set({ niche: e.target.value })} className={inputCls} aria-describedby="ig-niche-hint" />
          <p id="ig-niche-hint" className="mt-1 text-[13px] text-site-slate">{r.nicheHint}</p>
        </div>
        <div>
          <p className={labelCls}>{r.grid}</p>
          <p className="-mt-1 mb-2 text-[13px] text-site-slate">{r.gridHint}</p>
          <input ref={fileRef} id="ig-grid" type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => onImage(e.target.files?.[0])} aria-label={r.grid} />
          <div className="flex flex-wrap items-center gap-3">
            {value.image && <img src={value.image} alt="" className="h-20 w-auto rounded-xl border border-site-paper" />}
            <PillButton variant="soft" onClick={() => fileRef.current?.click()} className="bg-site-paper! hover:bg-[#ece6d8]!">
              <ImageUp className="h-4 w-4" aria-hidden="true" />
              {value.image ? r.gridReplace : r.gridChoose}
            </PillButton>
            {value.image && (
              <button type="button" onClick={() => set({ image: null })} className="inline-flex items-center gap-1 rounded-sm text-[15px] font-semibold text-site-slate hover:text-site-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-site-cyanotype">
                <X className="h-4 w-4" aria-hidden="true" />
                {r.gridRemove}
              </button>
            )}
          </div>
          {imgError && <p role="alert" className="mt-2 text-[15px] text-[#B42318]">{imgError}</p>}
        </div>
      </div>
      <p className="mt-5 flex gap-2 text-[14px] leading-snug text-site-slate">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-site-cyanotype" aria-hidden="true" />
        {r.privacy}
      </p>
    </section>
  );
};

const CopyButton: React.FC<{ text: string }> = ({ text }) => {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={() => navigator.clipboard?.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1800); }).catch(() => {})}
      className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-3 py-1.5 text-[13px] font-semibold text-site-ink hover:bg-white/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-site-cyanotype print:hidden"
    >
      {done ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
      {done ? t.aiReview.copied : t.aiReview.copy}
    </button>
  );
};

const PartBlock: React.FC<{ title: string; part: ReviewPart; full: boolean; children?: React.ReactNode }> = ({ title, part, full, children }) => {
  const a = t.aiReview;
  return (
    <div className="rounded-frame bg-site-paper p-4 sm:p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-lg font-semibold text-site-ink">{title}</h3>
        <span className="text-2xl font-bold text-site-ink">{part.score}<span className="text-base font-medium text-site-slate">{a.outOf10}</span></span>
      </div>
      {part.verdict && <p className="mt-1 text-[15px] leading-normal text-site-graphite">{part.verdict}</p>}
      {full && part.strengths.length > 0 && (
        <>
          <p className="mt-3 text-[13px] font-semibold text-[#1E5B36]">{a.strengths}</p>
          <ul className="mt-1 space-y-1 text-[15px] leading-snug text-site-slate">{part.strengths.map((x) => <li key={x}>+ {x}</li>)}</ul>
        </>
      )}
      {part.problems.length > 0 && (
        <>
          <p className="mt-3 text-[13px] font-semibold text-[#8F1E14]">{a.problems}</p>
          <ul className="mt-1 space-y-1 text-[15px] leading-snug text-site-slate">{part.problems.map((x) => <li key={x}>– {x}</li>)}</ul>
        </>
      )}
      {children}
    </div>
  );
};

/** The AI review. Free view: bio verdict and one rewrite. Full report: everything. */
const AiReviewCard: React.FC<{ review: ReviewState; full: boolean; onRetry: () => void }> = ({ review, full, onRetry }) => {
  const a = t.aiReview;
  if (review.status === "idle") return null;
  return (
    <section aria-labelledby="ig-ai" className={cardCls} aria-busy={review.status === "loading"}>
      <h2 id="ig-ai" className="flex items-center gap-2 text-2xl font-semibold leading-tight text-site-ink">
        <Sparkles className="h-5 w-5 text-site-amber" aria-hidden="true" />
        {a.title}
      </h2>
      <div aria-live="polite">
        {review.status === "loading" && (
          <p className="mt-4 flex items-center gap-2 text-[15px] text-site-slate">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            {a.loading}
          </p>
        )}
        {review.status === "error" && (
          <div className="mt-4">
            <p role="alert" className="text-[15px] text-site-graphite">{a.errors[review.code] ?? a.errors.default}</p>
            {!["too_many_requests", "daily_limit", "bio_too_long"].includes(review.code) && (
              <PillButton variant="soft" onClick={onRetry} className="mt-3 bg-site-paper! hover:bg-[#ece6d8]! print:hidden">
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                {a.retry}
              </PillButton>
            )}
          </div>
        )}
      </div>
      {review.status === "done" && (() => {
        const { bio, link, grid } = review.data;
        const rewrites = full ? bio.rewrites : bio.rewrites.slice(0, 1);
        const lf = link?.facts;
        const facts = lf?.ok
          ? [
              lf.loadMs != null ? a.linkFacts.loaded(lf.loadMs) : "",
              lf.redirects ? a.linkFacts.redirects(lf.redirects) : "",
              lf.https === false ? a.linkFacts.noHttps : "",
              lf.mobileReady === false ? a.linkFacts.noMobile : "",
              lf.kind ? a.linkFacts.kind(lf.kind) : "",
              lf.actions?.length ? a.linkFacts.actions(lf.actions) : a.linkFacts.noActions,
            ].filter(Boolean)
          : [];
        return (
          <div className="mt-5 space-y-3">
            <PartBlock title={a.parts.bio} part={full ? bio : { ...bio, problems: bio.problems.slice(0, 2) }} full={full}>
              {rewrites.length > 0 && (
                <>
                  <p className="mt-4 text-[13px] font-semibold text-site-ink">{a.rewritesTitle}</p>
                  <ul className="mt-2 space-y-2">
                    {rewrites.map((rw, i) => (
                      <li key={i} className="flex items-start justify-between gap-3 rounded-xl bg-[#E4ECF7] p-3.5">
                        <p className="whitespace-pre-line text-[15px] leading-snug text-site-ink">{rw}</p>
                        <CopyButton text={rw} />
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-[13px] text-site-slate">{a.rewritesNote}</p>
                </>
              )}
              {full && bio.nameSuggestion && <p className="mt-3 text-[15px] font-medium text-site-ink">{a.nameSuggestion(bio.nameSuggestion)}</p>}
            </PartBlock>

            {full && link && (
              <PartBlock title={a.parts.link} part={link} full>
                {lf && !lf.ok && lf.problem && <p className="mt-2 text-[15px] font-medium text-[#8F1E14]">{a.linkProblems[lf.problem] ?? a.linkProblems.error}</p>}
                {facts.length > 0 && (
                  <ul className="mt-2 flex flex-wrap gap-1.5">
                    {facts.map((f) => <li key={f} className="rounded-full bg-white px-2.5 py-1 text-[13px] text-site-ink">{f}</li>)}
                  </ul>
                )}
              </PartBlock>
            )}
            {full && grid && <PartBlock title={a.parts.grid} part={grid} full />}

            {!full && (link || grid || bio.rewrites.length > 1) && (
              <p className="flex items-center gap-2 text-[15px] font-medium text-site-ink">
                <Lock className="h-4 w-4 shrink-0 text-site-cyanotype" aria-hidden="true" />
                {a.teaser}
              </p>
            )}
          </div>
        );
      })()}
    </section>
  );
};

/* ------------------------------------------------------------------ */
/* Results                                                              */
/* ------------------------------------------------------------------ */

const LabelChip: React.FC<{ score: number }> = ({ score }) => {
  const l = scoreLabel(score);
  return <span className={`rounded-full px-3 py-1 text-[13px] font-semibold ${LABEL_COLOUR[l]}`}>{t.results.labels[l]}</span>;
};

const AreaCard: React.FC<{ area: AreaScore }> = ({ area }) => {
  const a = t.results.areas[area.id];
  return (
    <li className="rounded-frame bg-site-paper p-4 sm:p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-lg font-semibold text-site-ink">{a.title}</h3>
        {area.score != null ? (
          <span className="text-2xl font-bold text-site-ink">{area.score}</span>
        ) : (
          <span className="text-[15px] font-semibold text-site-slate">–</span>
        )}
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-white" aria-hidden="true">
        {area.score != null && <div className="h-full rounded-full bg-site-cyanotype" style={{ width: `${area.score}%` }} />}
      </div>
      <p className="mt-2 text-[14px] leading-snug text-site-slate">{a.desc}</p>
      <p className="mt-1 font-mono text-[11px] text-site-cyanotype">{t.results.basis[area.basis]}</p>
    </li>
  );
};

const FixList: React.FC<{ fixes: Fix[] }> = ({ fixes }) => (
  <ol className="space-y-3">
    {fixes.map((f, i) => {
      const c = fixCopy(f);
      return (
        <li key={`${f.id}-${i}`} className="flex gap-3.5 rounded-frame bg-site-paper p-4 sm:p-5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-site-amber text-[15px] font-bold text-site-ink">{i + 1}</span>
          <div>
            <h4 className="font-semibold leading-tight text-site-ink">{c.title}</h4>
            <p className="mt-1 text-[15px] leading-normal text-site-slate">{c.body}</p>
          </div>
        </li>
      );
    })}
  </ol>
);

const PatternList: React.FC<{ patterns: Pattern[] }> = ({ patterns }) => (
  <ul className="space-y-3">
    {patterns.map((pt) => (
      <li key={`${pt.id}-${pt.param ?? ""}`} className="flex gap-3.5 rounded-frame bg-[#E4ECF7] p-4 sm:p-5">
        <Lightbulb className="mt-0.5 h-5 w-5 shrink-0 text-site-cyanotype" aria-hidden="true" />
        <div>
          <p className="font-semibold leading-snug text-site-ink">{igPatternSentence(pt)}</p>
          <p className="mt-1 text-[14px] text-site-slate">{t.patterns.basedOn(pt.withCount, pt.withoutCount)}</p>
        </div>
      </li>
    ))}
  </ul>
);

/** "What works in your posts". Free view shows the strongest pattern; the full report shows them all. */
const Patterns: React.FC<{ data: DataSummary | null; full: boolean }> = ({ data, full }) => {
  const c = t.patterns;
  const message = !data
    ? c.upload
    : data.postsWithReach < MIN_PATTERN_POSTS
      ? c.tooFew
      : data.patterns.length === 0
        ? c.none
        : null;
  const shown = data ? (full ? data.patterns : data.patterns.slice(0, 1)) : [];
  const hidden = data ? data.patterns.length - shown.length : 0;
  return (
    <div>
      <h3 className="text-lg font-semibold text-site-ink">{c.title}</h3>
      <p className="mt-0.5 text-[15px] leading-normal text-site-slate">{c.intro}</p>
      <div className="mt-3">
        {message ? (
          <p className="rounded-frame bg-site-paper p-4 text-[15px] leading-normal text-site-slate">{message}</p>
        ) : (
          <>
            <PatternList patterns={shown} />
            {hidden > 0 && (
              <p className="mt-3 flex items-center gap-2 text-[15px] font-medium text-site-ink">
                <Lock className="h-4 w-4 shrink-0 text-site-cyanotype" aria-hidden="true" />
                {c.teaser(hidden)}
              </p>
            )}
            {full && <p className="mt-3 text-[13px] leading-snug text-site-slate">{c.hedge}</p>}
          </>
        )}
      </div>
    </div>
  );
};

const Gate: React.FC<{ handle: string; result: HealthResult; review: ReviewState; onUnlock: () => void }> = ({ handle, result, review, onUnlock }) => {
  const g = t.gate;
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitting(true);
    setError("");
    try {
      // Firebase loads on submit, so the page itself doesn't download it.
      const [{ db }, { collection, addDoc, serverTimestamp }] = await Promise.all([loadFirebase(), import("firebase/firestore")]);
      const score = (id: string) => result.areas.find((a) => a.id === id)?.score ?? null;
      // Scores and counts only. The visitor's post file never leaves the browser.
      const leadRef = await addDoc(collection(db, "leads"), {
        name: "",
        email: email.trim(),
        businessName: handle ? `@${handle}` : "",
        instagramHandle: handle,
        resourceId: "ig-health-check",
        resourceTitle: "Instagram health check",
        source: "ig-health-check",
        healthCheck: {
          overall: result.overall,
          profile: score("profile"),
          consistency: score("consistency"),
          engagement: score("engagement"),
          shareability: score("shareability"),
          postsAnalysed: result.data?.posts ?? 0,
          topFixes: result.fixes.slice(0, 3).map((f) => f.id),
          ...(review.status === "done"
            ? { aiBio: review.data.bio.score, aiLink: review.data.link?.score ?? null, aiGrid: review.data.grid?.score ?? null }
            : {}),
        },
        timestamp: serverTimestamp(),
      });
      reportEvent("lead", leadRef.id);
      onUnlock();
    } catch (err) {
      console.error("Failed to save health check lead:", err);
      setError(g.error);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={onSubmit} aria-labelledby="ig-gate" className="rounded-card bg-site-ink p-6 text-site-paper sm:p-9 print:hidden">
      <h2 id="ig-gate" className="flex items-center gap-2 text-2xl font-semibold leading-tight">
        <Lock className="h-5 w-5 text-site-amber" aria-hidden="true" />
        {g.title}
      </h2>
      <p className="mt-1.5 text-base leading-normal text-site-paper/75">{g.body}</p>
      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label htmlFor="ig-email" className="mb-1.5 block text-[15px] font-medium">{g.email}</label>
          <input id="ig-email" type="email" required autoComplete="email" placeholder={g.emailPlaceholder} value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
        </div>
        <PillButton type="submit" variant="primary" size="lg" disabled={submitting} className="focus-visible:ring-offset-site-ink">
          {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {submitting ? g.submitting : g.submit}
        </PillButton>
      </div>
      {error && <p role="alert" className="mt-3 text-[15px] text-[#FFB4AB]">{error}</p>}
      <p className="mt-3 text-[13px] leading-snug text-site-paper/60">{g.consent}</p>
    </form>
  );
};

const Stat: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="rounded-frame bg-site-paper p-4">
    <dt className="text-[13px] text-site-slate">{label}</dt>
    <dd className="mt-0.5 text-xl font-bold text-site-ink">{value}</dd>
  </div>
);

const FullReport: React.FC<{ result: HealthResult }> = ({ result }) => {
  const r = t.report;
  const d: DataSummary | null = result.data;
  return (
    <section aria-labelledby="ig-report" className={cardCls}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="ig-report" className="text-2xl font-semibold leading-tight text-site-ink">{r.title}</h2>
        <PillButton variant="soft" onClick={() => window.print()} className="bg-site-paper! hover:bg-[#ece6d8]! print:hidden" title={r.pdfHint}>
          <Printer className="h-4 w-4" aria-hidden="true" />
          {r.print}
        </PillButton>
      </div>

      <h3 className="mt-6 text-lg font-semibold text-site-ink">{r.allFixes}</h3>
      <div className="mt-3">{result.fixes.length ? <FixList fixes={result.fixes} /> : <p className="text-site-slate">{r.noFixes}</p>}</div>

      {d && (
        <div className="mt-8">
          <Patterns data={d} full />
        </div>
      )}

      {d && (
        <>
          <h3 className="mt-8 text-lg font-semibold text-site-ink">{r.numbersTitle}</h3>
          <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Stat label={r.numbers.posts} value={fmtNum(d.posts)} />
            {d.postsPerWeek != null && <Stat label={r.numbers.perWeek} value={fmtNum(d.postsPerWeek)} />}
            {d.longestGapDays != null && <Stat label={r.numbers.gap} value={r.numbers.days(d.longestGapDays)} />}
            <Stat label={r.numbers.reach} value={fmtNum(d.medianReach)} />
            {d.medianEngagementRate != null && <Stat label={r.numbers.engagement} value={fmtPct(d.medianEngagementRate)} />}
            {d.medianSaveShareRate != null && <Stat label={r.numbers.saveShare} value={fmtPct(d.medianSaveShareRate)} />}
          </dl>

          {d.formats.length > 1 && (
            <>
              <h3 className="mt-8 text-lg font-semibold text-site-ink">{r.formatsTitle}</h3>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[420px] text-left text-[15px]">
                  <thead className="text-[13px] text-site-slate">
                    <tr>
                      <th className="py-2 pr-3 font-medium">{r.formatCols.format}</th>
                      <th className="py-2 pr-3 text-right font-medium">{r.formatCols.posts}</th>
                      <th className="py-2 pr-3 text-right font-medium">{r.formatCols.reach}</th>
                      <th className="py-2 text-right font-medium">{r.formatCols.rate}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.formats.map((f) => (
                      <tr key={f.format} className="border-t border-site-paper">
                        <td className="py-2 pr-3 font-semibold capitalize text-site-ink">{igFormatName(f.format)}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{f.posts}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{fmtNum(f.medianReach)}</td>
                        <td className="py-2 text-right tabular-nums">{fmtPct(f.medianEngagementRate)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {d.days.length >= 2 && (
            <>
              <h3 className="mt-8 text-lg font-semibold text-site-ink">{r.daysTitle}</h3>
              <p className="text-[14px] text-site-slate">{r.daysNote}</p>
              <ol className="mt-3 flex flex-wrap gap-2">
                {d.days.slice(0, 3).map((day) => (
                  <li key={day.day} className="rounded-full bg-site-paper px-4 py-2 text-[15px]">
                    <span className="font-semibold text-site-ink">{day.day}</span>
                    <span className="text-site-slate"> · {fmtNum(day.medianReach)}</span>
                  </li>
                ))}
              </ol>
            </>
          )}

          {d.topPosts.length > 0 && (
            <>
              <h3 className="mt-8 text-lg font-semibold text-site-ink">{r.topTitle}</h3>
              <p className="text-[14px] text-site-slate">{r.topNote}</p>
              <ol className="mt-3 space-y-2">
                {d.topPosts.map((p, i) => (
                  <li key={i} className="rounded-frame bg-site-paper p-4">
                    <p className="font-semibold leading-snug text-site-ink">{p.title}</p>
                    <p className="mt-1 text-[14px] text-site-slate">
                      {[fmtDate(p.date || null), igFormatName(p.format), `${fmtNum(p.reach)} reached`, `${fmtPct(p.engagementRate)} engaged`].filter(Boolean).join(" · ")}
                    </p>
                  </li>
                ))}
              </ol>
            </>
          )}

          {d.notes.length > 0 && (
            <ul className="mt-6 space-y-1 text-[14px] text-site-slate">
              {d.notes.map((n) => <li key={n}>· {r.notes[n]}</li>)}
            </ul>
          )}
        </>
      )}
    </section>
  );
};

/* ------------------------------------------------------------------ */
/* Page                                                                 */
/* ------------------------------------------------------------------ */

export const IgHealthCheckPage: React.FC = () => {
  const p = t.profile;
  const [handle, setHandle] = useState("");
  const [answers, setAnswers] = useState<Partial<Record<ProfileQuestionId, Answer>>>({});
  const [frequency, setFrequency] = useState<Frequency | undefined>();
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [result, setResult] = useState<HealthResult | null>(null);
  const [unlocked, setUnlocked] = useState(false);
  const [profileText, setProfileText] = useState<ProfileText>({ name: "", bio: "", link: "", niche: "", image: null });
  const [review, setReview] = useState<ReviewState>({ status: "idle" });
  const lastReviewKey = useRef("");
  const resultsRef = useRef<HTMLDivElement>(null);

  const cleanHandle = handle.trim().replace(/^@+/, "").replace(/\s+/g, "");
  const left = PROFILE_QUESTIONS.filter((q) => !answers[q.id]).length;

  const bioTooLong = charCount(profileText.bio) > 150;

  const runReview = async (force = false) => {
    const body = { handle: cleanHandle, ...profileText, bio: profileText.bio.trim() };
    const key = JSON.stringify(body);
    // Same inputs as last time: keep the review we already have.
    if (!force && key === lastReviewKey.current && review.status === "done") return;
    lastReviewKey.current = key;
    setReview({ status: "loading" });
    try {
      const res = await fetch(`${API_BASE_URL}/api/ig-review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: key,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.bio) setReview({ status: "error", code: json?.error || "default" });
      else setReview({ status: "done", data: json as AiReview });
    } catch (err) {
      console.error("AI review failed:", err);
      setReview({ status: "error", code: "default" });
    }
  };

  const onScore = (e: React.FormEvent) => {
    e.preventDefault();
    if (left > 0 || bioTooLong) return;
    setResult(scoreHealth({ answers, frequency, posts: posts ?? [] }));
    setUnlocked(false);
    if (profileText.bio.trim()) runReview();
    else setReview({ status: "idle" });
    requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const restart = () => {
    setResult(null);
    setUnlocked(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <SiteShell>
      <SEO title={t.seo.title} description={t.seo.description} path="/ighealthcheck" image={ogImage("ighealthcheck")} />
      <Breadcrumbs
        currentPath="/ighealthcheck"
        items={[{ label: crumbs.home, to: "/" }, { label: freeTools.page.crumb, to: "/resources" }, { label: t.crumb }]}
      />
      <PageHero tight tag={t.tag} title={t.title} subtitle={t.subtitle} />

      <Container className="mt-12 max-w-[820px]!">
        <form onSubmit={onScore} className="space-y-5 print:hidden" noValidate>
          <Reveal>
            <section aria-labelledby="ig-profile" className={cardCls}>
              <p className={stepTag}>{p.step}</p>
              <h2 id="ig-profile" className="mt-1 text-2xl font-semibold leading-tight text-site-ink">{p.title}</h2>
              <p className="mt-1.5 text-base leading-normal text-site-slate">{p.body}</p>

              <div className="mt-5">
                <label htmlFor="ig-handle" className={labelCls}>{p.handle}</label>
                <input id="ig-handle" type="text" autoComplete="off" placeholder={p.handlePlaceholder} value={handle} onChange={(e) => setHandle(e.target.value)} className={inputCls} />
              </div>

              <ol className="mt-6 space-y-5">
                {PROFILE_QUESTIONS.map((q, i) => {
                  const c = p.questions[q.id];
                  return (
                    <li key={q.id}>
                      <fieldset>
                        <legend className="text-base font-semibold leading-snug text-site-ink">
                          <span className="mr-1.5 text-site-cyanotype">{i + 1}.</span>
                          {c.q}
                        </legend>
                        <p className="mt-0.5 text-[14px] leading-snug text-site-slate">{c.hint}</p>
                        <div className="mt-2.5 flex flex-wrap gap-2">
                          {(["yes", "partly", "no"] as Answer[]).map((a) => (
                            <Choice key={a} name={q.id} value={a} checked={answers[q.id] === a} onChange={() => setAnswers((s) => ({ ...s, [q.id]: a }))}>
                              {p.answers[a]}
                            </Choice>
                          ))}
                        </div>
                      </fieldset>
                    </li>
                  );
                })}
                <li>
                  <fieldset>
                    <legend className="text-base font-semibold leading-snug text-site-ink">
                      <span className="mr-1.5 text-site-cyanotype">{PROFILE_QUESTIONS.length + 1}.</span>
                      {p.frequency.q}
                    </legend>
                    <p className="mt-0.5 text-[14px] leading-snug text-site-slate">{p.frequency.hint}</p>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {(Object.keys(p.frequency.options) as Frequency[]).map((f) => (
                        <Choice key={f} name="frequency" value={f} checked={frequency === f} onChange={() => setFrequency(f)}>
                          {p.frequency.options[f]}
                        </Choice>
                      ))}
                    </div>
                  </fieldset>
                </li>
              </ol>
            </section>
          </Reveal>

          <Reveal delay={0.05}>
            <Upload posts={posts} onPosts={setPosts} />
          </Reveal>

          <Reveal delay={0.05}>
            <ProfileTextStep value={profileText} onChange={setProfileText} />
          </Reveal>

          <div className="flex flex-col items-center gap-2 pt-2">
            <PillButton type="submit" variant="primary" size="lg" disabled={left > 0 || bioTooLong}>
              {t.submit}
            </PillButton>
            {left > 0 && <p className="text-[15px] text-site-slate" aria-live="polite">{t.needAnswers(left)}</p>}
            {left === 0 && bioTooLong && <p className="text-[15px] text-[#B42318]" aria-live="polite">{t.aiReview.errors.bio_too_long}</p>}
          </div>
        </form>

        {result && (
          <div ref={resultsRef} className="mt-12 scroll-mt-28 space-y-5">
            <section aria-labelledby="ig-results" className={cardCls}>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 id="ig-results" className="text-2xl font-semibold leading-tight text-site-ink">{t.results.title(cleanHandle)}</h2>
                  <div className="mt-3 flex items-baseline gap-2">
                    <span className="text-[64px] font-bold leading-none text-site-ink">{result.overall}</span>
                    <span className="text-base text-site-slate">{t.results.outOf}</span>
                  </div>
                  <div className="mt-3"><LabelChip score={result.overall} /></div>
                </div>
                <button type="button" onClick={restart} className="inline-flex items-center gap-1.5 rounded-sm text-[15px] font-semibold text-site-cyanotype hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-site-cyanotype print:hidden">
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  {t.results.restart}
                </button>
              </div>

              <ul className="mt-6 grid gap-3 sm:grid-cols-2">
                {result.areas.map((a) => <AreaCard key={a.id} area={a} />)}
              </ul>
              {result.data && <p className="mt-3 text-[13px] leading-snug text-site-slate">{t.results.bandsNote}</p>}

              {!unlocked && (
                <div className="mt-8">
                  <Patterns data={result.data} full={false} />
                </div>
              )}

              {!unlocked && result.fixes.length > 0 && (
                <>
                  <h3 className="mt-8 text-lg font-semibold text-site-ink">{t.results.fixesTitle}</h3>
                  <div className="mt-3"><FixList fixes={result.fixes.slice(0, 3)} /></div>
                </>
              )}
            </section>

            <AiReviewCard review={review} full={unlocked} onRetry={() => runReview(true)} />

            {unlocked ? <FullReport result={result} /> : <Gate handle={cleanHandle} result={result} review={review} onUnlock={() => setUnlocked(true)} />}
          </div>
        )}
      </Container>

      <div className="print:hidden">
        <CtaBlock title={t.cta.title} body={t.cta.body} button={t.cta.button} />
      </div>
    </SiteShell>
  );
};

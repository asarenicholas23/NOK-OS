import React, { useMemo, useState } from "react";
import { CalendarDays, Copy, Check } from "lucide-react";
import { useBrand } from "../../context/BrandContext";
import { briefHook, briefPlatforms, briefPrimaryPlatform, captionFor, briefSummaryLine, type BriefStatus, type CreativeBrief } from "../../lib/briefs";
import { ActionButton, Card, Chip, Empty, Field, Segments, Sheet, copyText, type Tone } from "./ui";

type Filter = "upcoming" | "client" | "changes";

const STATUS_TONE: Record<BriefStatus, Tone> = {
  Draft: "neutral",
  Proposed: "accent",
  Approved: "up",
  "Changes Requested": "warn",
  "In Progress": "accent",
  Rejected: "down",
};

const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const dayLabel = (date: string) => {
  const today = todayKey();
  const tomorrow = new Date(Date.now() + 86_400_000);
  const tomorrowKey = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, "0")}-${String(tomorrow.getDate()).padStart(2, "0")}`;
  if (date === today) return "Today";
  if (date === tomorrowKey) return "Tomorrow";
  return new Date(`${date}T12:00:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" });
};

export const MobileContent: React.FC = () => {
  const { brands, activeBrandId, setActiveBrandId, briefs } = useBrand();
  const [filter, setFilter] = useState<Filter>("upcoming");
  const [openId, setOpenId] = useState<string | null>(null);
  const [copiedPlatform, setCopiedPlatform] = useState<string | null>(null);

  const groups = useMemo(() => {
    const today = todayKey();
    const horizon = new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10);
    const dated = briefs.filter((b) => b.date).sort((a, b) => a.date!.localeCompare(b.date!));
    return {
      upcoming: dated.filter((b) => b.date! >= today && b.date! <= horizon && b.status !== "Rejected"),
      client: briefs.filter((b) => b.status === "Proposed"),
      changes: briefs.filter((b) => b.status === "Changes Requested"),
    };
  }, [briefs]);
  const list = groups[filter];
  const open = briefs.find((b) => b.id === openId) || null;

  // Upcoming view is grouped by day.
  const byDay = useMemo(() => {
    const m = new Map<string, CreativeBrief[]>();
    for (const b of list) {
      const k = filter === "upcoming" ? b.date || "" : "";
      m.set(k, [...(m.get(k) || []), b]);
    }
    return [...m.entries()];
  }, [list, filter]);

  return (
    <div className="space-y-4">
      {brands.length > 1 && (
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-4 px-4">
          {brands.map((b) => (
            <button
              key={b.id}
              onClick={() => setActiveBrandId(b.id)}
              className={`shrink-0 px-3 h-8 rounded-full text-[13px] font-semibold border ${
                b.id === activeBrandId
                  ? "border-[var(--fin-accent)] text-[var(--fin-accent-text)] bg-[var(--fin-accent-wash)]"
                  : "border-[var(--fin-line)] text-[var(--fin-sub)]"
              }`}
            >
              {b.name}
            </button>
          ))}
        </div>
      )}

      <Segments<Filter>
        value={filter}
        onChange={setFilter}
        options={[
          { id: "upcoming", label: "Next 2 weeks", count: groups.upcoming.length },
          { id: "client", label: "With client", count: groups.client.length },
          { id: "changes", label: "Needs changes", count: groups.changes.length },
        ]}
      />

      {list.length === 0 ? (
        <Empty icon={CalendarDays} title="Nothing here" text="Plan and write briefs on a computer; they show up here." />
      ) : (
        byDay.map(([day, items]) => (
          <section key={day || "all"} className="space-y-2">
            {day && <h3 className="text-[13px] font-bold text-[var(--fin-sub)] uppercase tracking-[0.06em]">{dayLabel(day)}</h3>}
            {items.map((b) => (
              <Card key={b.id} onClick={() => setOpenId(b.id)}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[15px] font-semibold text-[var(--fin-ink)] line-clamp-2">{briefHook(b)}</div>
                    <div className="mt-0.5 text-[12.5px] text-[var(--fin-sub)] truncate">
                      {[briefPrimaryPlatform(b), !day && b.date ? dayLabel(b.date) : null].filter(Boolean).join(" · ")}
                    </div>
                  </div>
                  <Chip tone={STATUS_TONE[b.status] || "neutral"}>{b.status}</Chip>
                </div>
              </Card>
            ))}
          </section>
        ))
      )}

      <Sheet open={!!open} onClose={() => { setOpenId(null); setCopiedPlatform(null); }} title={open ? briefHook(open) : ""}>
        {open && (() => {
          const platforms = briefPlatforms(open);
          const captions = (platforms.length ? platforms : [undefined]).map((pl) => ({ platform: pl, text: captionFor(open, pl) }));
          const unique = captions.filter((c, i) => c.text && captions.findIndex((x) => x.text === c.text) === i);
          return (
            <>
              <div className="flex flex-wrap gap-2 items-center">
                <Chip tone={STATUS_TONE[open.status] || "neutral"}>{open.status}</Chip>
                {open.date && <span className="text-[13px] text-[var(--fin-sub)]">{dayLabel(open.date)}</span>}
                {platforms.length > 0 && <span className="text-[13px] text-[var(--fin-sub)]">· {platforms.join(", ")}</span>}
              </div>
              {open.revisionNotes && open.status === "Changes Requested" && (
                <div className="rounded-xl p-3 bg-[var(--fin-warn-bg)] text-[var(--fin-warn)] text-[13.5px] whitespace-pre-line">
                  <div className="font-bold mb-0.5">Client asked for</div>
                  {open.revisionNotes}
                </div>
              )}
              {briefSummaryLine(open) && <Field label="Key message">{briefSummaryLine(open)}</Field>}
              {unique.length === 0 ? (
                <p className="text-[13px] text-[var(--fin-sub)]">No caption written yet.</p>
              ) : (
                unique.map((c) => (
                  <div key={c.platform || "caption"} className="space-y-2">
                    <Field label={c.platform ? `Caption · ${c.platform}` : "Caption"}>{c.text}</Field>
                    <ActionButton
                      icon={copiedPlatform === (c.platform || "") ? Check : Copy}
                      onClick={async () => {
                        if (await copyText(c.text!)) setCopiedPlatform(c.platform || "");
                      }}
                    >
                      {copiedPlatform === (c.platform || "") ? "Copied" : "Copy caption"}
                    </ActionButton>
                  </div>
                ))
              )}
            </>
          );
        })()}
      </Sheet>
    </div>
  );
};

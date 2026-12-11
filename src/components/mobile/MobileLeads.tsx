import React, { useMemo, useState } from "react";
import { Inbox, Mail, Search, Copy, Check } from "lucide-react";
import { useBrand } from "../../context/BrandContext";
import type { Lead } from "../../lib/firebase";
import { ActionButton, Card, Chip, Empty, Field, Sheet, copyText, timeAgo } from "./ui";

const leadTime = (l: Lead): number => {
  const t = l.timestamp;
  if (!t) return 0;
  if (typeof t.toMillis === "function") return t.toMillis();
  if (typeof t.seconds === "number") return t.seconds * 1000;
  const parsed = Date.parse(t);
  return Number.isFinite(parsed) ? parsed : 0;
};

const sourceLabel = (s: string) =>
  s === "ig-health-check" ? "IG health check" : s === "ig-health-check-waitlist" ? "IG waitlist" : s === "resources-page" ? "Resources" : s || "Website";

export const MobileLeads: React.FC = () => {
  const { leads } = useBrand();
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return [...leads]
      .filter((l) => !needle || [l.name, l.email, l.businessName, l.resourceTitle].some((v) => (v || "").toLowerCase().includes(needle)))
      .sort((a, b) => leadTime(b) - leadTime(a));
  }, [leads, q]);
  const open = leads.find((l) => l.id === openId) || null;

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--fin-faint)] pointer-events-none" />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={`Search ${leads.length} leads`}
          className="fin-input w-full rounded-xl pl-10 pr-4 h-11 text-[15px]"
        />
      </div>

      {list.length === 0 ? (
        <Empty icon={Inbox} title={q ? "No matches" : "No leads yet"} text={q ? undefined : "People who grab a free resource land here."} />
      ) : (
        <div className="fin-card divide-y divide-[var(--fin-line)] overflow-hidden">
          {list.map((l) => (
            <button key={l.id} onClick={() => setOpenId(l.id)} className="w-full text-left p-3.5 active:bg-[var(--fin-track)]">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[14.5px] font-semibold text-[var(--fin-ink)] truncate">{l.name || l.email}</span>
                <span className="text-[11px] text-[var(--fin-faint)] shrink-0">{timeAgo(leadTime(l) || null)}</span>
              </div>
              <div className="mt-0.5 flex items-center gap-2">
                <span className="text-[12.5px] text-[var(--fin-sub)] truncate flex-1">{l.resourceTitle || l.businessName}</span>
                <Chip>{sourceLabel(l.source)}</Chip>
              </div>
            </button>
          ))}
        </div>
      )}

      <Sheet open={!!open} onClose={() => { setOpenId(null); setCopied(false); }} title={open ? open.name || open.email : ""}>
        {open && (
          <>
            <div className="flex gap-2">
              <ActionButton
                primary
                icon={Mail}
                href={`mailto:${open.email}?subject=${encodeURIComponent(`Your ${open.resourceTitle || "resource"} from N.O.K Social`)}&body=${encodeURIComponent(`Hi${open.name ? ` ${open.name}` : ""},\n\n`)}`}
              >
                Email
              </ActionButton>
              <ActionButton icon={copied ? Check : Copy} onClick={async () => setCopied(await copyText(open.email))}>
                {copied ? "Copied" : "Copy email"}
              </ActionButton>
            </div>
            <Field label="Email">{open.email}</Field>
            {open.businessName && <Field label="Business">{open.businessName}</Field>}
            {open.resourceTitle && <Field label="Wanted">{open.resourceTitle}</Field>}
            <Field label="Source">{sourceLabel(open.source)}</Field>
            {leadTime(open) > 0 && (
              <Field label="Signed up">
                {new Date(leadTime(open)).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
              </Field>
            )}
          </>
        )}
      </Sheet>
    </div>
  );
};

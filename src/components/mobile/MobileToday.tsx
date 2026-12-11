import React, { useMemo } from "react";
import { BellRing, CalendarCheck, Eye, FileText, Inbox, MessageSquare, Wallet, PhoneCall, Sparkles } from "lucide-react";
import { useCms } from "../../context/CmsContext";
import { useBrand } from "../../context/BrandContext";
import type { ClientActivity } from "../../lib/useClientActivity";
import type { Proposal } from "../../data/cmsData";
import { formatSlotFull, slotIdToDate } from "../../utils/discoverySlots";
import { Card, Empty, timeAgo } from "./ui";
import type { MobileTab } from "./MobileOsShell";

const ICON: Record<ClientActivity["kind"], React.ComponentType<{ className?: string }>> = {
  lead: Inbox,
  booking: CalendarCheck,
  calendar_review: CalendarCheck,
  proposal_view: Eye,
  proposal_comment: MessageSquare,
  payment: Wallet,
};

export const TAB_FOR_KIND: Record<ClientActivity["kind"], MobileTab> = {
  lead: "leads",
  booking: "calls",
  calendar_review: "content",
  proposal_view: "proposals",
  proposal_comment: "proposals",
  payment: "proposals",
};

interface Props {
  activity: {
    items: ClientActivity[];
    unread: number;
    markRead: (id: string) => void;
    markAllRead: () => void;
    permission: NotificationPermission | "unsupported";
    requestPermission: () => void;
  };
  proposals: Proposal[];
  onOpenTab: (tab: MobileTab) => void;
}

export const MobileToday: React.FC<Props> = ({ activity, proposals, onOpenTab }) => {
  const { discoveryRequests } = useCms();
  const { user, briefs } = useBrand();

  const nextCall = useMemo(() => {
    const now = Date.now();
    return discoveryRequests
      .filter((r) => r.slotStart && !r.slotReleased && r.status !== "Closed" && slotIdToDate(r.slotStart).getTime() > now - 60 * 60_000)
      .sort((a, b) => a.slotStart!.localeCompare(b.slotStart!))[0];
  }, [discoveryRequests]);

  const stats = [
    { label: "New calls", value: discoveryRequests.filter((r) => r.status === "New").length, tab: "calls" as const, icon: PhoneCall },
    {
      label: "Proposals waiting",
      value: proposals.filter((p) => p.status === "sent" || p.status === "changes_requested").length,
      tab: "proposals" as const,
      icon: FileText,
    },
    { label: "Briefs need changes", value: briefs.filter((b) => b.status === "Changes Requested").length, tab: "content" as const, icon: Sparkles },
  ];

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const firstName = (user?.displayName || user?.email || "").split(/[\s@.]/)[0];

  return (
    <div className="space-y-5">
      <div>
        <p className="text-[13px] text-[var(--fin-sub)]">
          {new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}
        </p>
        <h1 className="text-[24px] font-bold text-[var(--fin-ink)] leading-tight">
          {greeting}
          {firstName ? `, ${firstName.charAt(0).toUpperCase()}${firstName.slice(1)}` : ""}
        </h1>
      </div>

      {nextCall && (
        <Card onClick={() => onOpenTab("calls")} className="!bg-[var(--fin-accent)] !text-[var(--fin-on-accent)] border-0">
          <div className="text-[11px] uppercase tracking-[0.1em] font-semibold opacity-80">Next call</div>
          <div className="mt-1 text-[17px] font-bold">{nextCall.name}</div>
          <div className="text-[13px] opacity-90">
            {nextCall.businessName} · {formatSlotFull(nextCall.slotStart!)}
          </div>
        </Card>
      )}

      <div className="grid grid-cols-3 gap-2.5">
        {stats.map((s) => (
          <button key={s.label} onClick={() => onOpenTab(s.tab)} className="fin-card p-3 text-left active:scale-[0.98] transition-transform">
            <s.icon className="w-4 h-4 text-[var(--fin-accent-text)]" />
            <div className="mt-2 text-[22px] font-bold text-[var(--fin-ink)] leading-none">{s.value}</div>
            <div className="mt-1 text-[11px] text-[var(--fin-sub)] leading-tight">{s.label}</div>
          </button>
        ))}
      </div>

      {activity.permission === "default" && (
        <button onClick={activity.requestPermission} className="w-full fin-card p-3.5 flex items-center gap-3 text-left">
          <BellRing className="w-5 h-5 text-[var(--fin-accent-text)] shrink-0" />
          <span className="text-[13px] text-[var(--fin-sub)]">
            <span className="font-semibold text-[var(--fin-ink)]">Allow alerts</span> so new activity pops up while the app is open.
          </span>
        </button>
      )}

      <section>
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-[15px] font-bold text-[var(--fin-ink)]">Client activity</h2>
          {activity.unread > 0 && (
            <button onClick={activity.markAllRead} className="text-[13px] font-semibold text-[var(--fin-accent-text)]">
              Mark all read
            </button>
          )}
        </div>
        {activity.items.length === 0 ? (
          <div className="fin-card">
            <Empty icon={Inbox} title="Nothing yet" text="New leads, bookings and client responses show up here." />
          </div>
        ) : (
          <div className="fin-card divide-y divide-[var(--fin-line)] overflow-hidden">
            {activity.items.map((n) => {
              const Icon = ICON[n.kind] || FileText;
              return (
                <button
                  key={n.id}
                  onClick={() => {
                    if (!n.read) activity.markRead(n.id);
                    onOpenTab(TAB_FOR_KIND[n.kind] || "today");
                  }}
                  className="w-full text-left flex gap-3 p-3.5 active:bg-[var(--fin-track)]"
                >
                  <span className="relative w-9 h-9 rounded-full bg-[var(--fin-accent-wash)] flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4 text-[var(--fin-accent-text)]" />
                    {!n.read && <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[var(--fin-accent)] ring-2 ring-[var(--fin-card)]" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-start justify-between gap-2">
                      <span className={`text-[14px] leading-snug ${n.read ? "text-[var(--fin-sub)]" : "font-semibold text-[var(--fin-ink)]"}`}>{n.title}</span>
                      <span className="text-[11px] text-[var(--fin-faint)] shrink-0 mt-0.5">{timeAgo(n.createdAt)}</span>
                    </span>
                    <span className="block mt-0.5 text-[12.5px] text-[var(--fin-sub)] line-clamp-2 whitespace-pre-line">{n.body}</span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

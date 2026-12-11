/**
 * NOK OS on a phone: a top bar and five bottom tabs, no side menu. Only the
 * things that make sense on the go (client activity, calls, leads, proposals,
 * this fortnight's content). Writing briefs, analytics, AI tools and the site
 * CMS stay on the desktop layout.
 */
import React, { useEffect, useState } from "react";
import { Home, PhoneCall, Inbox, FileText, CalendarDays, Sun, Moon, LogOut } from "lucide-react";
import { useBrand } from "../../context/BrandContext";
import { useCms } from "../../context/CmsContext";
import { useClientActivity } from "../../lib/useClientActivity";
import { subscribeToProposals } from "../../lib/proposals";
import type { Proposal } from "../../data/cmsData";
import { NokMark } from "../OsSidebar";
import { MobileToday } from "./MobileToday";
import { MobileCalls } from "./MobileCalls";
import { MobileLeads } from "./MobileLeads";
import { MobileProposals, hasUnreadComments } from "./MobileProposals";
import { MobileContent } from "./MobileContent";

export type MobileTab = "today" | "calls" | "leads" | "proposals" | "content";

const TABS: { id: MobileTab; label: string; title: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "today", label: "Today", title: "Today", icon: Home },
  { id: "calls", label: "Calls", title: "Discovery calls", icon: PhoneCall },
  { id: "leads", label: "Leads", title: "Leads", icon: Inbox },
  { id: "proposals", label: "Proposals", title: "Proposals", icon: FileText },
  { id: "content", label: "Content", title: "Content", icon: CalendarDays },
];

const TAB_KEY = "nok-os-mobile-tab";

export const MobileOsShell: React.FC = () => {
  const { user, theme, setTheme, logout, activeBrand } = useBrand();
  const { discoveryRequests } = useCms();
  const activity = useClientActivity(!!user);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [tab, setTabState] = useState<MobileTab>(() => {
    try {
      const saved = sessionStorage.getItem(TAB_KEY) as MobileTab | null;
      return saved && TABS.some((t) => t.id === saved) ? saved : "today";
    } catch {
      return "today";
    }
  });

  useEffect(() => subscribeToProposals(setProposals), []);

  const setTab = (t: MobileTab) => {
    setTabState(t);
    try {
      sessionStorage.setItem(TAB_KEY, t);
    } catch {}
    window.scrollTo({ top: 0 });
  };

  const badges: Partial<Record<MobileTab, number>> = {
    today: activity.unread,
    calls: discoveryRequests.filter((r) => r.status === "New").length,
    proposals: proposals.filter(hasUnreadComments).length,
  };
  const current = TABS.find((t) => t.id === tab)!;

  return (
    <div className="fin-scope fin-page min-h-[100dvh] font-sans">
      <header className="fin-topbar sticky top-0 z-40 pt-[env(safe-area-inset-top)]">
        <div className="h-14 px-4 flex items-center gap-3">
          <span className="w-8 h-8 rounded-full bg-[var(--fin-accent-wash)] text-[var(--fin-ink)] flex items-center justify-center shrink-0">
            <NokMark className="w-5 h-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[16px] font-bold text-[var(--fin-ink)] leading-tight truncate">{current.title}</div>
            {tab === "content" && activeBrand && <div className="text-[11.5px] text-[var(--fin-sub)] truncate">{activeBrand.name}</div>}
          </div>
          <button
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            className="fin-iconbtn w-9 h-9"
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          >
            {theme === "dark" ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
          </button>
          <button
            onClick={() => {
              if (window.confirm("Sign out of NOK OS?")) logout();
            }}
            className="fin-iconbtn w-9 h-9"
            aria-label="Sign out"
          >
            <LogOut className="w-[18px] h-[18px]" />
          </button>
        </div>
      </header>

      <main className="px-4 pt-4 pb-[calc(env(safe-area-inset-bottom)+5.5rem)]">
        {tab === "today" && <MobileToday activity={activity} proposals={proposals} onOpenTab={setTab} />}
        {tab === "calls" && <MobileCalls />}
        {tab === "leads" && <MobileLeads />}
        {tab === "proposals" && <MobileProposals proposals={proposals} />}
        {tab === "content" && <MobileContent />}
      </main>

      <nav
        className="fixed bottom-0 inset-x-0 z-50 border-t border-[var(--fin-line)] bg-[var(--fin-card)]/95 backdrop-blur pb-[env(safe-area-inset-bottom)]"
        aria-label="Sections"
      >
        <div className="grid grid-cols-5 h-16">
          {TABS.map((t) => {
            const active = t.id === tab;
            const badge = badges[t.id] || 0;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                aria-current={active ? "page" : undefined}
                className={`relative flex flex-col items-center justify-center gap-1 text-[10.5px] font-semibold ${
                  active ? "text-[var(--fin-accent-text)]" : "text-[var(--fin-faint)]"
                }`}
              >
                <span className={`relative flex items-center justify-center w-12 h-7 rounded-full ${active ? "bg-[var(--fin-accent-wash)]" : ""}`}>
                  <t.icon className="w-[20px] h-[20px]" />
                  {badge > 0 && (
                    <span className="absolute -top-1 right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--fin-accent)] text-[var(--fin-on-accent)] text-[10px] font-bold flex items-center justify-center">
                      {badge > 99 ? "99+" : badge}
                    </span>
                  )}
                </span>
                {t.label}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};

export default MobileOsShell;

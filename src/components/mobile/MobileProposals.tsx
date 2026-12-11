import React, { useEffect, useMemo, useRef, useState } from "react";
import { FileText, Share2, ExternalLink, Send, Loader2 } from "lucide-react";
import { auth } from "../../lib/firebase";
import { addStaffReply, markProposalSeen, proposalLink, subscribeToProposalComments } from "../../lib/proposals";
import { proposalTotals, type Proposal, type ProposalComment, type ProposalStatus } from "../../data/cmsData";
import { ActionButton, Card, Chip, Empty, Field, Segments, Sheet, ghs, shareOrCopy, timeAgo, type Tone } from "./ui";

type Filter = "open" | "won" | "all";

const STATUS: Record<ProposalStatus, { label: string; tone: Tone }> = {
  draft: { label: "Draft", tone: "neutral" },
  sent: { label: "Sent", tone: "accent" },
  changes_requested: { label: "Changes requested", tone: "warn" },
  accepted: { label: "Accepted", tone: "up" },
  declined: { label: "Declined", tone: "down" },
};

export const hasUnreadComments = (p: Proposal) =>
  !!p.lastClientCommentAt && (!p.staffSeenAt || p.lastClientCommentAt > p.staffSeenAt);

const ProposalDetail: React.FC<{ proposal: Proposal }> = ({ proposal: p }) => {
  const [comments, setComments] = useState<ProposalComment[]>([]);
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => subscribeToProposalComments(p.id, setComments), [p.id]);
  useEffect(() => {
    if (hasUnreadComments(p)) markProposalSeen(p.id).catch(() => {});
  }, [p.id, p.lastClientCommentAt]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [comments.length]);

  const total = p.acceptedTotal || proposalTotals(p).total;
  const sent = !!p.sentVersion;

  const send = async () => {
    if (!reply.trim()) return;
    setSending(true);
    try {
      const u = auth.currentUser;
      await addStaffReply(p, u?.displayName || u?.email?.split("@")[0] || "N.O.K Social team", reply.trim());
      setReply("");
    } catch {
      setNote("Couldn't send. Check your connection.");
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      {sent && (
        <div className="flex gap-2">
          <ActionButton
            primary
            icon={Share2}
            onClick={async () => {
              const r = await shareOrCopy({ title: p.title, url: proposalLink(p) });
              setNote(r === "copied" ? "Link copied" : r === "failed" ? "Couldn't copy the link" : "");
            }}
          >
            Share link
          </ActionButton>
          <ActionButton href={proposalLink(p)} icon={ExternalLink}>Open</ActionButton>
        </div>
      )}
      {note && <p className="text-[12.5px] text-[var(--fin-accent-text)]">{note}</p>}

      <div className="grid grid-cols-2 gap-3">
        <Field label="Status"><Chip tone={STATUS[p.status].tone}>{STATUS[p.status].label}</Chip></Field>
        <Field label={p.acceptedTotal ? "Accepted total" : "Total"}>{ghs(total)}</Field>
        <Field label="Paid">{ghs(p.amountPaid)}{p.paymentStatus === "paid_in_full" ? " (in full)" : ""}</Field>
        <Field label="Client opened">{p.lastViewedAt ? timeAgo(p.lastViewedAt) : "Not yet"}</Field>
      </div>
      <Field label="Client">{p.clientName}{p.businessName ? ` · ${p.businessName}` : ""}</Field>
      {p.hasUnsentChanges && <p className="text-[12.5px] text-[var(--fin-warn)]">Has edits not yet sent to the client. Send them from a computer.</p>}

      <div>
        <div className="text-[11px] uppercase tracking-[0.08em] text-[var(--fin-faint)] font-semibold mb-2">Conversation</div>
        {comments.length === 0 ? (
          <p className="text-[13px] text-[var(--fin-sub)]">No comments yet.</p>
        ) : (
          <div className="space-y-2">
            {comments.map((c) => (
              <div key={c.id} className={`flex ${c.author === "staff" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-[14px] ${
                    c.author === "staff" ? "bg-[var(--fin-accent)] text-[var(--fin-on-accent)] rounded-br-md" : "bg-[var(--fin-track)] text-[var(--fin-ink)] rounded-bl-md"
                  }`}
                >
                  {c.kind === "change_request" && <div className="text-[11px] font-bold uppercase tracking-wide opacity-80">Change request</div>}
                  {c.section && <div className="text-[11px] opacity-75">On: {c.section}</div>}
                  <div className="whitespace-pre-line break-words">{c.message}</div>
                  <div className="mt-0.5 text-[10.5px] opacity-70">{c.name} · {timeAgo(c.createdAt)}</div>
                </div>
              </div>
            ))}
            <div ref={endRef} />
          </div>
        )}
      </div>

      {sent && (
        <div className="flex items-end gap-2 sticky bottom-0 fin-page pt-2">
          <textarea
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            rows={1}
            placeholder="Reply to the client…"
            className="fin-input flex-1 rounded-2xl px-3.5 py-2.5 text-[15px] resize-none max-h-32"
          />
          <button
            onClick={send}
            disabled={sending || !reply.trim()}
            className="w-11 h-11 rounded-full bg-[var(--fin-accent)] text-[var(--fin-on-accent)] flex items-center justify-center disabled:opacity-50 shrink-0"
            aria-label="Send reply"
          >
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          </button>
        </div>
      )}
    </>
  );
};

export const MobileProposals: React.FC<{ proposals: Proposal[] }> = ({ proposals }) => {
  const [filter, setFilter] = useState<Filter>("open");
  const [openId, setOpenId] = useState<string | null>(null);

  const groups = useMemo(() => {
    const open = proposals.filter((p) => p.status === "sent" || p.status === "changes_requested" || p.status === "draft");
    const won = proposals.filter((p) => p.status === "accepted");
    return { open, won, all: proposals };
  }, [proposals]);
  const list = groups[filter];
  const open = proposals.find((p) => p.id === openId) || null;

  return (
    <div className="space-y-4">
      <Segments<Filter>
        value={filter}
        onChange={setFilter}
        options={[
          { id: "open", label: "Open", count: groups.open.length },
          { id: "won", label: "Won", count: groups.won.length },
          { id: "all", label: "All" },
        ]}
      />

      {list.length === 0 ? (
        <Empty icon={FileText} title="No proposals here" text="Proposals are written on a computer; you can follow them here." />
      ) : (
        <div className="space-y-2.5">
          {list.map((p) => (
            <Card key={p.id} onClick={() => setOpenId(p.id)}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[15px] font-semibold text-[var(--fin-ink)] truncate flex items-center gap-2">
                    {hasUnreadComments(p) && <span className="w-2 h-2 rounded-full bg-[var(--fin-accent)] shrink-0" aria-label="New comment" />}
                    <span className="truncate">{p.clientName || p.businessName}</span>
                  </div>
                  <div className="text-[13px] text-[var(--fin-sub)] truncate">{p.title}</div>
                </div>
                <Chip tone={STATUS[p.status].tone}>{STATUS[p.status].label}</Chip>
              </div>
              <div className="mt-2 flex items-center gap-2 text-[12.5px] text-[var(--fin-sub)]">
                {p.amountPaid ? <span className="font-semibold text-[var(--fin-up)]">{ghs(p.amountPaid)} paid</span> : <span>{ghs(p.acceptedTotal || proposalTotals(p).total)}</span>}
                <span className="text-[var(--fin-faint)]">·</span>
                <span className="truncate">
                  {p.lastClientCommentAt ? `Comment ${timeAgo(p.lastClientCommentAt)}` : p.lastViewedAt ? `Opened ${timeAgo(p.lastViewedAt)}` : p.sentAt ? `Sent ${timeAgo(p.sentAt)}` : "Not sent"}
                </span>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Sheet open={!!open} onClose={() => setOpenId(null)} title={open ? open.clientName || open.title : ""}>
        {open && <ProposalDetail proposal={open} />}
      </Sheet>
    </div>
  );
};

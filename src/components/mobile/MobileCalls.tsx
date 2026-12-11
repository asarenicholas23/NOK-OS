import React, { useMemo, useState } from "react";
import { Mail, MessageCircle, PhoneCall, Copy, Check } from "lucide-react";
import { useCms } from "../../context/CmsContext";
import type { DiscoveryRequest } from "../../data/cmsData";
import { formatSlotFull, formatSlotTime, slotIdToDate, viewerIsOffGmt } from "../../utils/discoverySlots";
import { ActionButton, Card, Chip, Empty, Field, Segments, Sheet, copyText, type Tone } from "./ui";

type Filter = "upcoming" | "new" | "all";
const STATUSES: DiscoveryRequest["status"][] = ["New", "Contacted", "Scheduled", "Converted", "Closed"];
const STATUS_TONE: Record<DiscoveryRequest["status"], Tone> = {
  New: "up",
  Contacted: "warn",
  Scheduled: "accent",
  Converted: "accent",
  Closed: "neutral",
};

const isUpcoming = (r: DiscoveryRequest) =>
  !!r.slotStart && !r.slotReleased && r.status !== "Closed" && slotIdToDate(r.slotStart).getTime() > Date.now() - 60 * 60_000;

// Same opening messages the desktop CMS uses.
function contactLinks(req: DiscoveryRequest) {
  const booked = req.slotStart && !req.slotReleased;
  const whatsappMsg =
    req.source === "manual"
      ? `Hello ${req.name}! Great to connect about ${req.businessName} and the *${req.serviceTier}* package with N.O.K Social.`
      : `Hello ${req.name}! Thank you for booking a Discovery Call for ${req.businessName} with N.O.K Social.${
          booked ? `\n\nYour call is booked for *${formatSlotFull(req.slotStart!)}*.` : ""
        }\n\nRegarding your interest in the *${req.serviceTier}* tier...`;
  const phone = (req.phone || "").replace(/[^0-9]/g, "");
  return {
    whatsapp: phone ? `https://wa.me/${phone}?text=${encodeURIComponent(whatsappMsg)}` : null,
    mail: `mailto:${req.email}?subject=${encodeURIComponent(`N.O.K Social — Discovery Call for ${req.businessName}`)}&body=${encodeURIComponent(
      `Hello ${req.name},\n\nThank you for booking a Discovery Call with N.O.K Social regarding ${req.businessName}.\n\n${
        booked ? `This confirms your call on ${formatSlotFull(req.slotStart!)}.` : "When would be the best time for our strategy team to connect?"
      }`
    )}`,
    tel: phone ? `tel:+${phone}` : null,
  };
}

export const MobileCalls: React.FC = () => {
  const { discoveryRequests, updateDiscoveryRequestStatus } = useCms();
  const [filter, setFilter] = useState<Filter>("upcoming");
  const [openId, setOpenId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);

  const upcoming = useMemo(
    () => discoveryRequests.filter(isUpcoming).sort((a, b) => a.slotStart!.localeCompare(b.slotStart!)),
    [discoveryRequests]
  );
  const fresh = useMemo(() => discoveryRequests.filter((r) => r.status === "New"), [discoveryRequests]);
  const all = useMemo(() => [...discoveryRequests].sort((a, b) => b.id.localeCompare(a.id)), [discoveryRequests]);
  const list = filter === "upcoming" ? upcoming : filter === "new" ? fresh : all;
  const open = discoveryRequests.find((r) => r.id === openId) || null;

  return (
    <div className="space-y-4">
      <Segments<Filter>
        value={filter}
        onChange={setFilter}
        options={[
          { id: "upcoming", label: "Upcoming", count: upcoming.length },
          { id: "new", label: "New", count: fresh.length },
          { id: "all", label: "All" },
        ]}
      />

      {list.length === 0 ? (
        <Empty
          icon={PhoneCall}
          title={filter === "upcoming" ? "No calls booked" : filter === "new" ? "No new requests" : "No requests yet"}
          text="Bookings from the website land here."
        />
      ) : (
        <div className="space-y-2.5">
          {list.map((r) => (
            <Card key={r.id} onClick={() => setOpenId(r.id)}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[15px] font-semibold text-[var(--fin-ink)] truncate">{r.name}</div>
                  <div className="text-[13px] text-[var(--fin-sub)] truncate">{r.businessName}</div>
                </div>
                <Chip tone={STATUS_TONE[r.status]}>{r.status}</Chip>
              </div>
              <div className="mt-2 flex items-center gap-2 text-[12.5px] text-[var(--fin-sub)]">
                {r.slotStart && !r.slotReleased ? (
                  <span className="font-semibold text-[var(--fin-accent-text)]">{formatSlotFull(r.slotStart)}</span>
                ) : (
                  <span>{r.source === "manual" ? "Added by hand" : "No time picked"}</span>
                )}
                <span className="text-[var(--fin-faint)]">·</span>
                <span className="truncate">{r.serviceTier}</span>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Sheet open={!!open} onClose={() => { setOpenId(null); setCopied(false); }} title={open?.name || ""}>
        {open && (() => {
          const links = contactLinks(open);
          return (
            <>
              <div className="flex gap-2">
                <ActionButton href={links.mail} icon={Mail} primary>Email</ActionButton>
                {links.whatsapp && <ActionButton href={links.whatsapp} icon={MessageCircle}>WhatsApp</ActionButton>}
                {links.tel && <ActionButton href={links.tel} icon={PhoneCall}>Call</ActionButton>}
              </div>

              {open.slotStart && (
                <Field label={open.slotReleased ? "Call (cancelled)" : "Call time"}>
                  {formatSlotFull(open.slotStart)}
                  {viewerIsOffGmt() && !open.slotReleased && (
                    <span className="text-[var(--fin-sub)]"> ({formatSlotTime(open.slotStart, Intl.DateTimeFormat().resolvedOptions().timeZone)} your time)</span>
                  )}
                </Field>
              )}
              <Field label="Business">{open.businessName}</Field>
              <Field label="Interested in">{open.serviceTier}</Field>
              <Field label="Email">
                <button
                  className="inline-flex items-center gap-1.5 text-[var(--fin-accent-text)]"
                  onClick={async () => setCopied(await copyText(open.email))}
                >
                  {open.email}
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </Field>
              {open.phone && <Field label="Phone">{open.phone}</Field>}
              {open.notes && <Field label="Notes">{open.notes}</Field>}
              <Field label="Received">{open.createdAt}</Field>

              <div>
                <div className="text-[11px] uppercase tracking-[0.08em] text-[var(--fin-faint)] font-semibold mb-1.5">Status</div>
                <div className="flex flex-wrap gap-1.5">
                  {STATUSES.map((s) => (
                    <button
                      key={s}
                      disabled={saving}
                      onClick={async () => {
                        if (s === open.status) return;
                        setSaving(true);
                        try {
                          await updateDiscoveryRequestStatus(open.id, s);
                        } finally {
                          setSaving(false);
                        }
                      }}
                      className={`px-3 py-1.5 rounded-full text-[13px] font-semibold ${
                        s === open.status
                          ? "bg-[var(--fin-accent)] text-[var(--fin-on-accent)]"
                          : "bg-[var(--fin-track)] text-[var(--fin-sub)]"
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            </>
          );
        })()}
      </Sheet>
    </div>
  );
};

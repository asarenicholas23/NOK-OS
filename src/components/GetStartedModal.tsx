import React, { useEffect, useId, useRef } from "react";
import { X, ArrowRight, CalendarClock } from "lucide-react";
import { useCms } from "../context/CmsContext";
import { DEFAULT_DEPOSIT_PERCENT, ServicePackage } from "../data/cmsData";
import { getStarted as t } from "../content/siteContent";

interface GetStartedModalProps {
  /** Packages visitors sign up for directly (fixed-price, one-time). */
  packages: ServicePackage[];
  onClose: () => void;
  onSignup: (packageId: string) => void;
  onBookCall: () => void;
}

/**
 * The chooser behind every general "Get started" button: sign up for a
 * one-time service now, or book a discovery call for bigger work.
 */
export const GetStartedModal: React.FC<GetStartedModalProps> = ({ packages, onClose, onSignup, onBookCall }) => {
  const { callAvailability } = useCms();
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      opener?.focus?.();
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-site-ink/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-card bg-white p-6 font-site text-site-graphite outline-none sm:rounded-card sm:p-8 animate-in fade-in slide-in-from-bottom-4 duration-300 motion-reduce:animate-none"
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-5 top-5 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-site-paper text-site-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-site-cyanotype"
          aria-label={t.close}
        >
          <X className="h-4 w-4" />
        </button>

        <h2 id={titleId} className="pr-12 text-2xl font-bold leading-tight text-site-ink sm:text-[28px]">
          {t.title}
        </h2>

        <section aria-labelledby={`${titleId}-one`} className="mt-5">
          <h3 id={`${titleId}-one`} className="text-lg font-semibold text-site-ink">
            {t.oneTimeTitle}
          </h3>
          <p className="mt-1 text-[15px] leading-normal text-site-slate">{t.oneTimeBody(DEFAULT_DEPOSIT_PERCENT)}</p>
          <ul className="mt-3 space-y-2.5">
            {packages.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => onSignup(p.id)}
                  className="group flex w-full cursor-pointer items-center gap-4 rounded-frame bg-site-paper p-4 text-left transition-colors duration-300 ease-soft hover:bg-[#ece6d8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-site-cyanotype"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-site-ink">{p.title}</span>
                    <span className="mt-0.5 block text-[14px] leading-snug text-site-slate">{p.desc}</span>
                    <span className="mt-1.5 block font-mono text-[15px] text-site-ink">
                      {p.ghsPrice} <span className="font-site text-[13px] text-site-slate">{p.period.toLowerCase()}</span>
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1 text-[15px] font-semibold text-site-ink">
                    {t.choose}
                    <ArrowRight className="h-4 w-4 transition-transform duration-300 ease-soft group-hover:translate-x-0.5" aria-hidden="true" />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby={`${titleId}-call`} className="mt-6 rounded-frame bg-site-ink p-5 text-site-paper">
          <h3 id={`${titleId}-call`} className="text-lg font-semibold">
            {t.callTitle}
          </h3>
          <p className="mt-1 text-[15px] leading-normal text-site-paper/80">{t.callBody(callAvailability.slotMinutes)}</p>
          <button
            type="button"
            onClick={onBookCall}
            className="mt-4 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-site-amber px-5 py-3 font-semibold text-site-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-site-paper focus-visible:ring-offset-2 focus-visible:ring-offset-site-ink"
          >
            <CalendarClock className="h-4 w-4" aria-hidden="true" />
            {t.callButton}
          </button>
        </section>
      </div>
    </div>
  );
};

export default GetStartedModal;

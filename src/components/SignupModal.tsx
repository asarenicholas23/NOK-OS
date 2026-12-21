import React, { useEffect, useId, useRef, useState } from "react";
import { X, Loader2, AlertTriangle, MessageSquare, ArrowRight } from "lucide-react";
import { useCms } from "../context/CmsContext";
import { DEFAULT_DEPOSIT_PERCENT, ServicePackage } from "../data/cmsData";
import { signup as t } from "../content/siteContent";
import { API_BASE_URL } from "../lib/apiOrigin";

interface SignupModalProps {
  pkg: ServicePackage & { price?: { min: number } };
  onClose: () => void;
  /** Switches to the discovery-call form instead. */
  onBookCall: () => void;
}

const ghs = (n: number) => `GH₵ ${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

/**
 * Direct sign-up for packages that are the same for every brand. The server
 * saves the lead and a ready-to-pay proposal, then the visitor goes to that
 * proposal's page to check the order and pay the deposit through Paystack.
 */
export const SignupModal: React.FC<SignupModalProps> = ({ pkg, onClose, onBookCall }) => {
  const { agencyInfo } = useCms();
  const [form, setForm] = useState({ name: "", email: "", phone: "", businessName: "", notes: "" });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const fid = useId();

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

  const price = pkg.price?.min ?? 0;
  const deposit = Math.round(price * (DEFAULT_DEPOSIT_PERCENT / 100) * 100) / 100;

  const whatsappUrl = () => {
    const phone = (agencyInfo.whatsapp || "+233235337886").replace(/[^0-9]/g, "");
    const msg = `Hi, I'd like to get started with ${pkg.title}.\n\n*Name:* ${form.name}\n*Business:* ${form.businessName}\n*Email:* ${form.email}`;
    return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const resp = await fetch(`${API_BASE_URL}/api/signup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packageId: pkg.id, ...form }),
      });
      const body = await resp.json().catch(() => ({}));
      if (resp.ok && typeof body.token === "string") {
        window.location.assign(`/proposal/${body.token}`);
        return;
      }
      setError(
        body.error === "invalid_details" ? t.errors.invalid : body.error === "payments_unavailable" ? t.errors.unavailable : t.errors.failed,
      );
    } catch {
      setError(t.errors.failed);
    }
    setSubmitting(false);
  };

  const field =
    "w-full rounded-frame bg-site-paper px-4 py-3 text-base text-site-graphite placeholder:text-site-slate/70 outline-none ring-site-cyanotype focus-visible:ring-2";
  const label = "mb-1.5 block text-[15px] font-semibold text-site-ink";
  const req = <span className="font-normal text-site-slate"> ({t.required})</span>;
  const input = (key: keyof typeof form, lbl: string, ph: string, type = "text", autoComplete?: string, required = true) => (
    <div>
      <label htmlFor={`${fid}-${key}`} className={label}>
        {lbl}
        {required && req}
      </label>
      <input
        id={`${fid}-${key}`}
        type={type}
        required={required}
        autoComplete={autoComplete}
        placeholder={ph}
        value={form[key]}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
        className={field}
      />
    </div>
  );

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

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="pr-12">
            <h2 id={titleId} className="text-2xl font-bold leading-tight text-site-ink sm:text-[28px]">
              {t.title(pkg.title)}
            </h2>
            <p className="mt-1.5 text-base leading-normal text-site-slate">{t.intro(DEFAULT_DEPOSIT_PERCENT)}</p>
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-frame bg-site-paper p-4">
            <div>
              <p className="text-[13px] text-site-slate">{t.priceLabel}</p>
              <p className="font-mono text-lg text-site-ink">{ghs(price)}</p>
            </div>
            <div>
              <p className="text-[13px] text-site-slate">{t.depositLabel(DEFAULT_DEPOSIT_PERCENT)}</p>
              <p className="font-mono text-lg text-site-ink">{ghs(deposit)}</p>
            </div>
          </div>

          <div className="space-y-4">
            {input("name", t.nameLabel, t.namePlaceholder, "text", "name")}
            {input("businessName", t.businessLabel, t.businessPlaceholder, "text", "organization")}
            {input("email", t.emailLabel, t.emailPlaceholder, "email", "email")}
            {input("phone", t.phoneLabel, t.phonePlaceholder, "tel", "tel")}
            <div>
              <label htmlFor={`${fid}-notes`} className={label}>
                {t.notesLabel}
              </label>
              <textarea
                id={`${fid}-notes`}
                rows={3}
                placeholder={t.notesPlaceholder}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className={`${field} resize-none`}
              />
            </div>
          </div>

          {error && (
            <p role="alert" className="flex items-start gap-2 rounded-frame bg-[#FBEFD9] p-3 text-[15px] text-site-ink">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-site-amber px-6 py-3.5 font-semibold text-site-ink disabled:cursor-wait disabled:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-site-cyanotype focus-visible:ring-offset-2"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ArrowRight className="h-4 w-4" aria-hidden="true" />}
            {submitting ? t.submitting : t.submit}
          </button>

          <div className="flex flex-col items-center gap-2 text-[15px]">
            <a
              href={whatsappUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-site-cyanotype underline-offset-2 hover:underline"
            >
              <MessageSquare className="h-4 w-4" aria-hidden="true" />
              {t.whatsappInstead}
            </a>
            <button type="button" onClick={onBookCall} className="cursor-pointer text-site-slate underline-offset-2 hover:underline">
              {t.callInstead}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default SignupModal;

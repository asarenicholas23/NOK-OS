// Small building blocks shared by the phone screens of NOK OS.
import React, { useEffect } from "react";
import { X } from "lucide-react";

export type Tone = "accent" | "up" | "down" | "warn" | "neutral";

const TONE: Record<Tone, string> = {
  accent: "bg-[var(--fin-accent-wash)] text-[var(--fin-accent-text)]",
  up: "bg-[var(--fin-up-bg)] text-[var(--fin-up)]",
  down: "bg-[var(--fin-down-bg)] text-[var(--fin-down)]",
  warn: "bg-[var(--fin-warn-bg)] text-[var(--fin-warn)]",
  neutral: "bg-[var(--fin-track)] text-[var(--fin-sub)]",
};

export const Chip: React.FC<{ tone?: Tone; children: React.ReactNode }> = ({ tone = "neutral", children }) => (
  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${TONE[tone]}`}>
    {children}
  </span>
);

// Segmented filter row at the top of a list.
export function Segments<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { id: T; label: string; count?: number }[];
}) {
  return (
    <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-4 px-4 pb-1">
      {options.map((o) => (
        <button
          key={o.id}
          onClick={() => onChange(o.id)}
          className={`shrink-0 px-3.5 py-1.5 rounded-full text-[13px] font-semibold transition-colors ${
            value === o.id
              ? "bg-[var(--fin-accent)] text-[var(--fin-on-accent)]"
              : "bg-[var(--fin-card)] text-[var(--fin-sub)] border border-[var(--fin-line)]"
          }`}
        >
          {o.label}
          {o.count ? <span className="ml-1 opacity-75">{o.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

export const Card: React.FC<{ onClick?: () => void; children: React.ReactNode; className?: string }> = ({
  onClick,
  children,
  className = "",
}) =>
  onClick ? (
    <button onClick={onClick} className={`w-full text-left fin-card p-4 active:scale-[0.99] transition-transform ${className}`}>
      {children}
    </button>
  ) : (
    <div className={`fin-card p-4 ${className}`}>{children}</div>
  );

export const Empty: React.FC<{ icon: React.ComponentType<{ className?: string }>; title: string; text?: string }> = ({
  icon: Icon,
  title,
  text,
}) => (
  <div className="py-14 px-6 text-center">
    <Icon className="w-8 h-8 mx-auto text-[var(--fin-faint)]" />
    <p className="mt-3 text-sm font-semibold text-[var(--fin-ink)]">{title}</p>
    {text && <p className="mt-1 text-[13px] text-[var(--fin-sub)]">{text}</p>}
  </div>
);

// Full-width action button used inside sheets.
export const ActionButton: React.FC<{
  href?: string;
  onClick?: () => void;
  icon: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
  primary?: boolean;
  disabled?: boolean;
}> = ({ href, onClick, icon: Icon, children, primary, disabled }) => {
  const cls = `flex-1 min-w-0 flex items-center justify-center gap-2 h-11 rounded-xl text-[14px] font-semibold ${
    primary
      ? "bg-[var(--fin-accent)] text-[var(--fin-on-accent)]"
      : "bg-[var(--fin-track)] text-[var(--fin-ink)]"
  } ${disabled ? "opacity-50" : ""}`;
  return href ? (
    <a href={href} target={href.startsWith("http") ? "_blank" : undefined} rel="noreferrer" className={cls}>
      <Icon className="w-4 h-4 shrink-0" />
      <span className="truncate">{children}</span>
    </a>
  ) : (
    <button onClick={onClick} disabled={disabled} className={cls}>
      <Icon className="w-4 h-4 shrink-0" />
      <span className="truncate">{children}</span>
    </button>
  );
};

// Bottom sheet for a record's details. Locks page scroll while open.
export const Sheet: React.FC<{ open: boolean; onClose: () => void; title: string; children: React.ReactNode }> = ({
  open,
  onClose,
  title,
  children,
}) => {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] flex flex-col justify-end" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative fin-page rounded-t-3xl max-h-[88vh] flex flex-col shadow-2xl animate-[sheetUp_.22s_ease-out]">
        <div className="flex items-center gap-3 px-5 pt-3 pb-3 border-b border-[var(--fin-line)]">
          <span className="absolute left-1/2 -translate-x-1/2 top-1.5 w-10 h-1 rounded-full bg-[var(--fin-track-hover)]" />
          <h2 className="flex-1 min-w-0 pt-2 text-[16px] font-bold text-[var(--fin-ink)] truncate">{title}</h2>
          <button onClick={onClose} className="mt-2 w-8 h-8 rounded-full bg-[var(--fin-track)] flex items-center justify-center" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 pt-4 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] space-y-4">{children}</div>
      </div>
    </div>
  );
};

export const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div>
    <div className="text-[11px] uppercase tracking-[0.08em] text-[var(--fin-faint)] font-semibold">{label}</div>
    <div className="mt-0.5 text-[14px] text-[var(--fin-ink)] whitespace-pre-line break-words">{children}</div>
  </div>
);

export function timeAgo(iso?: string | number | Date | null) {
  if (!iso) return "";
  const t = iso instanceof Date ? iso.getTime() : typeof iso === "number" ? iso : Date.parse(iso);
  const ms = Date.now() - t;
  if (!Number.isFinite(ms)) return "";
  const min = Math.floor(ms / 60000);
  if (min < 1) return "now";
  if (min < 60) return `${min}m ago`;
  if (min < 24 * 60) return `${Math.floor(min / 60)}h ago`;
  if (min < 7 * 24 * 60) return `${Math.floor(min / 1440)}d ago`;
  return new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export const ghs = (n?: number) => `GH¢${(n || 0).toLocaleString("en-GB", { maximumFractionDigits: 2 })}`;

// Copies text and reports whether it worked (clipboard needs a user gesture + HTTPS).
export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

// Native share sheet where the phone has one, otherwise copy.
export async function shareOrCopy(data: { title?: string; text?: string; url: string }) {
  if (navigator.share) {
    try {
      await navigator.share(data);
      return "shared" as const;
    } catch {
      return "cancelled" as const;
    }
  }
  return (await copyText(data.url)) ? ("copied" as const) : ("failed" as const);
}

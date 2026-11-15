import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { HelpCircle, X } from "lucide-react";
import { useAdminT } from "../../store/locale/locale";

const TERMS = [
  "dau",
  "retention",
  "netRevenue",
  "stickiness",
] as const;

/** Compact metric dictionary — portaled above page stacking contexts. */
export function MetricGlossary() {
  const { t } = useAdminT();
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; right: number }>({ top: 0, right: 0 });

  useEffect(() => {
    if (!open || !buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    setPos({
      top: rect.bottom + 8,
      right: Math.max(8, window.innerWidth - rect.right),
    });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      const t = e.target as Node;
      if (buttonRef.current?.contains(t) || panelRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onScroll = () => setOpen(false);
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
    };
  }, [open]);

  const panel =
    open && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-label={t("metrics.glossary.title")}
            className="fixed z-[9999] w-80 max-w-[min(20rem,calc(100vw-2rem))] rounded-xl border border-admin-border bg-admin-card p-3 shadow-[var(--shadow-admin)]"
            style={{ top: pos.top, right: pos.right }}
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-admin-text">
                {t("metrics.glossary.title")}
              </p>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded p-0.5 text-admin-text-muted hover:text-admin-text"
                aria-label={t("common.close")}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <ul className="max-h-72 space-y-2 overflow-y-auto">
              {TERMS.map((term) => (
                <li key={term}>
                  <p className="text-[11px] font-semibold text-admin-text">
                    {t(`metrics.term.${term}.label` as "metrics.term.dau.label")}
                  </p>
                  <p className="text-[10px] leading-snug text-admin-text-dim">
                    {t(`metrics.term.${term}.desc` as "metrics.term.dau.desc")}
                  </p>
                </li>
              ))}
            </ul>
          </div>,
          document.body,
        )
      : null;

  return (
    <div className="relative shrink-0">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="inline-flex items-center gap-1 rounded-lg border border-admin-border bg-admin-card px-2.5 py-1.5 text-[11px] font-semibold text-admin-text-dim transition hover:border-admin-primary/40 hover:text-admin-text"
        title={t("metrics.glossary.title")}
      >
        <HelpCircle className="h-3.5 w-3.5" />
        {t("metrics.glossary.button")}
      </button>
      {panel}
    </div>
  );
}

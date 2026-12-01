import { useState, type ReactNode } from "react";

interface Props {
  title: string;
  description?: string;
  icon?: ReactNode;
  defaultOpen?: boolean;
  /** When true, section is always expanded (no collapse control). */
  forceOpen?: boolean;
  children: ReactNode;
}

export function FormSection({
  title,
  description,
  icon,
  defaultOpen = true,
  forceOpen = false,
  children,
}: Props) {
  const [open, setOpen] = useState(defaultOpen);
  const isOpen = forceOpen || open;

  return (
    <section className="overflow-hidden rounded-2xl border border-admin-border/55 bg-admin-panel/20">
      {forceOpen ? (
        <div className="flex items-start gap-3 border-b border-admin-border/35 px-4 py-3.5 sm:px-5">
          {icon ? (
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-admin-primary/25 bg-admin-primary/10 text-base text-admin-primary">
              {icon}
            </span>
          ) : null}
          <div className="min-w-0">
            <h3 className="text-sm font-semibold tracking-tight text-admin-text">{title}</h3>
            {description ? (
              <p className="mt-1 text-xs leading-relaxed text-admin-text-dim">{description}</p>
            ) : null}
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-admin-primary/5 sm:px-5"
        >
          {icon ? (
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-admin-primary/25 bg-admin-primary/10 text-base text-admin-primary">
              {icon}
            </span>
          ) : null}
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold tracking-tight text-admin-text">{title}</span>
            {description ? (
              <span className="mt-1 block text-xs leading-relaxed text-admin-text-dim">{description}</span>
            ) : null}
          </span>
          <span className="mt-0.5 text-xs font-bold text-admin-text-dim">{isOpen ? "−" : "+"}</span>
        </button>
      )}
      {isOpen ? (
        <div
          className={`space-y-4 px-4 py-4 sm:px-5 sm:py-5 ${forceOpen ? "" : "border-t border-admin-border/35"}`}
        >
          {children}
        </div>
      ) : null}
    </section>
  );
}

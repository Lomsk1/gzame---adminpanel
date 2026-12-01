import type { ReactNode } from "react";

type Props = {
  label: string;
  hint?: string;
  required?: boolean;
  error?: string;
  optional?: boolean;
  optionalLabel?: string;
  children: ReactNode;
  className?: string;
};

export function WizardField({
  label,
  hint,
  required,
  error,
  optional,
  optionalLabel = "Optional",
  children,
  className = "",
}: Props) {
  return (
    <div className={`space-y-1.5 ${className}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <label className="text-sm font-semibold text-admin-text">
          {label}
          {required ? <span className="ml-1 text-admin-error">*</span> : null}
        </label>
        {optional ? (
          <span className="text-[10px] font-bold uppercase tracking-wide text-admin-text-muted">
            {optionalLabel}
          </span>
        ) : null}
      </div>
      {children}
      {error ? (
        <p className="text-xs text-admin-error">{error}</p>
      ) : hint ? (
        <p className="text-xs leading-relaxed text-admin-text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export function WizardHintBanner({
  tone = "info",
  children,
}: {
  tone?: "info" | "warning" | "success";
  children: ReactNode;
}) {
  const styles =
    tone === "warning"
      ? "border-amber-500/35 bg-amber-500/10 text-amber-100"
      : tone === "success"
        ? "border-admin-success/35 bg-admin-success/10 text-admin-success"
        : "border-admin-primary/30 bg-admin-primary/10 text-admin-text-dim";
  return (
    <div className={`rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed ${styles}`}>
      {children}
    </div>
  );
}

export function WizardToggleRow({
  checked,
  onChange,
  title,
  description,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  title: string;
  description: string;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className={`flex w-full items-start gap-3 rounded-xl border px-4 py-3.5 text-left transition-all ${
        checked
          ? "border-admin-primary bg-admin-primary/12 shadow-[0_0_0_1px_rgba(var(--admin-primary-rgb),0.2)]"
          : "border-admin-border/70 bg-admin-bg/30 hover:border-admin-border hover:bg-admin-panel/40"
      }`}
    >
      <span
        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-[11px] font-black transition-colors ${
          checked
            ? "border-admin-primary bg-admin-primary text-admin-bg"
            : "border-admin-border bg-admin-bg/50 text-transparent"
        }`}
      >
        ✓
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-admin-text">{title}</span>
        <span className="mt-1 block text-xs leading-relaxed text-admin-text-dim">{description}</span>
      </span>
    </button>
  );
}

export const WIZARD_INPUT_CLASS =
  "w-full rounded-xl border border-admin-border bg-admin-bg/50 px-3.5 py-2.5 text-sm text-admin-text outline-none transition-colors placeholder:text-admin-text-muted focus:border-admin-primary focus:ring-2 focus:ring-admin-primary/15 no-spinner";

export const WIZARD_SELECT_CLASS = WIZARD_INPUT_CLASS;

export const SPECIALTY_SUGGESTIONS = [
  "Life coach",
  "Therapist",
  "Psychologist",
  "Career coach",
  "Nutritionist",
  "Wellness coach",
  "Relationship counselor",
] as const;

export const TAG_SUGGESTIONS_BY_KEYWORD: Array<{ match: RegExp; tags: string[] }> = [
  { match: /therap|psych|counsel/i, tags: ["anxiety", "stress", "relationships", "self-esteem"] },
  { match: /career|job|work/i, tags: ["career", "interviews", "leadership", "burnout"] },
  { match: /nutri|diet|food/i, tags: ["nutrition", "habits", "energy", "weight"] },
  { match: /wellness|life|coach/i, tags: ["habits", "goals", "mindfulness", "balance"] },
  { match: /couples|relation/i, tags: ["couples", "communication", "conflict", "trust"] },
];

export function suggestedTagsForSpecialty(specialty: string): string[] {
  const hits = TAG_SUGGESTIONS_BY_KEYWORD.filter((row) => row.match.test(specialty));
  if (hits.length === 0) return ["anxiety", "career", "habits", "relationships"];
  return [...new Set(hits.flatMap((h) => h.tags))];
}

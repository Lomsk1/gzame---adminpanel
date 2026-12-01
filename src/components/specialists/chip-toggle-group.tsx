import { useMemo, useState, type ReactNode } from "react";
import { countryToFlag } from "./constants";

export type ChipOption = {
  value: string;
  label: string;
  hint?: string;
  /** Optional emoji / icon shown before the label */
  leading?: string;
};

export type ChipPreset = {
  id: string;
  label: string;
  values: string[];
};

type Variant = "dense" | "tiles" | "flags";

interface Props {
  options: ChipOption[];
  selected: string[];
  onChange: (next: string[]) => void;
  searchable?: boolean;
  searchPlaceholder?: string;
  emptyLabel?: string;
  /** @deprecated denseness is controlled by variant */
  columns?: 1 | 2;
  listClassName?: string;
  variant?: Variant;
  presets?: ChipPreset[];
  selectedLabel?: string;
  clearLabel?: string;
  allSelectedLabel?: string;
}

function SearchIcon() {
  return (
    <svg className="h-4 w-4 text-admin-text-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <circle cx="11" cy="11" r="7" />
      <path strokeLinecap="round" d="M20 20l-3-3" />
    </svg>
  );
}

function resolveLeading(opt: ChipOption, variant: Variant): string {
  if (opt.leading) return opt.leading;
  if (variant === "flags" && opt.value.length === 2) return countryToFlag(opt.value);
  return "";
}

export function ChipToggleGroup({
  options,
  selected,
  onChange,
  searchable = false,
  searchPlaceholder = "Search…",
  emptyLabel = "No options",
  listClassName,
  variant = "dense",
  presets,
  selectedLabel = "Selected",
  clearLabel = "Clear",
  allSelectedLabel,
}: Props) {
  const [query, setQuery] = useState("");

  const selectedSet = useMemo(() => new Set(selected), [selected]);

  const optionByValue = useMemo(() => {
    const map = new Map<string, ChipOption>();
    for (const o of options) map.set(o.value, o);
    return map;
  }, [options]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        o.value.toLowerCase().includes(q) ||
        o.hint?.toLowerCase().includes(q),
    );
  }, [options, query]);

  const toggle = (value: string) => {
    onChange(
      selectedSet.has(value)
        ? selected.filter((v) => v !== value)
        : [...selected, value],
    );
  };

  const applyPreset = (preset: ChipPreset) => {
    const next = new Set(selected);
    const allOn = preset.values.every((v) => next.has(v));
    if (allOn) {
      for (const v of preset.values) next.delete(v);
    } else {
      for (const v of preset.values) {
        if (optionByValue.has(v)) next.add(v);
      }
    }
    onChange([...next]);
  };

  const clearAll = () => onChange([]);

  const selectedOptions = selected
    .map((v) => optionByValue.get(v))
    .filter(Boolean) as ChipOption[];

  const listMax =
    listClassName ??
    (variant === "tiles" ? "max-h-none" : variant === "flags" ? "max-h-64" : "max-h-56");

  return (
    <div className="space-y-3">
      {/* Selected summary chips */}
      {selectedOptions.length > 0 ? (
        <div className="rounded-xl border border-admin-primary/25 bg-admin-primary/8 px-3 py-2.5">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-admin-primary">
              {selectedLabel}
              <span className="ml-1.5 font-mono text-admin-text">{selectedOptions.length}</span>
              {allSelectedLabel && selectedOptions.length === options.length ? (
                <span className="ml-1.5 font-normal normal-case text-admin-text-muted">
                  · {allSelectedLabel}
                </span>
              ) : null}
            </p>
            <button
              type="button"
              onClick={clearAll}
              className="text-[11px] font-semibold text-admin-text-muted transition-colors hover:text-admin-error"
            >
              {clearLabel}
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {selectedOptions.map((opt) => {
              const leading = resolveLeading(opt, variant);
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => toggle(opt.value)}
                  title={`Remove ${opt.label}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-admin-primary/35 bg-admin-bg/50 py-1 pl-2 pr-1.5 text-xs font-semibold text-admin-text transition-colors hover:border-admin-error/40 hover:text-admin-error"
                >
                  {leading ? <span className="text-sm leading-none">{leading}</span> : null}
                  <span className="max-w-[9rem] truncate">{opt.label}</span>
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-admin-panel/80 text-[10px] text-admin-text-muted">
                    ×
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Search */}
      {searchable ? (
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2">
            <SearchIcon />
          </span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full rounded-xl border border-admin-border bg-admin-bg/50 py-2.5 pl-10 pr-3 text-sm text-admin-text outline-none transition-colors placeholder:text-admin-text-muted focus:border-admin-primary focus:ring-2 focus:ring-admin-primary/15"
          />
        </div>
      ) : null}

      {/* Presets */}
      {presets && presets.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {presets.map((preset) => {
            const active =
              preset.values.length > 0 &&
              preset.values.every((v) => selectedSet.has(v));
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset)}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  active
                    ? "border-admin-primary bg-admin-primary text-admin-bg"
                    : "border-admin-border/80 bg-admin-panel/40 text-admin-text-dim hover:border-admin-primary/40 hover:text-admin-text"
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      ) : null}

      {/* Options */}
      {variant === "tiles" ? (
        <div className={`grid grid-cols-2 gap-2 sm:grid-cols-3 ${listMax}`}>
          {filtered.length === 0 ? (
            <p className="col-span-full py-6 text-center text-sm text-admin-text-muted">{emptyLabel}</p>
          ) : (
            filtered.map((opt) => {
              const on = selectedSet.has(opt.value);
              const leading = resolveLeading(opt, variant);
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => toggle(opt.value)}
                  className={`relative flex min-h-[4.75rem] flex-col items-start justify-between rounded-xl border p-3 text-left transition-all ${
                    on
                      ? "border-admin-primary bg-admin-primary/15 shadow-[0_0_0_1px_rgba(var(--admin-primary-rgb),0.2)]"
                      : "border-admin-border/60 bg-admin-bg/35 hover:border-admin-primary/35 hover:bg-admin-panel/50"
                  }`}
                >
                  <span
                    className={`absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-md border text-[10px] font-black ${
                      on
                        ? "border-admin-primary bg-admin-primary text-admin-bg"
                        : "border-admin-border text-transparent"
                    }`}
                  >
                    ✓
                  </span>
                  {leading ? (
                    <span className="mb-2 text-xl leading-none" aria-hidden>
                      {leading}
                    </span>
                  ) : null}
                  <span className="pr-6 text-sm font-semibold text-admin-text">{opt.label}</span>
                  {opt.hint ? (
                    <span className="mt-1 text-[11px] leading-snug text-admin-text-muted">{opt.hint}</span>
                  ) : null}
                </button>
              );
            })
          )}
        </div>
      ) : (
        <div
          className={`${listMax} overflow-y-auto custom-scrollbar rounded-xl border border-admin-border/55 bg-admin-bg/25 p-2`}
        >
          {filtered.length === 0 ? (
            <p className="px-2 py-8 text-center text-sm text-admin-text-muted">{emptyLabel}</p>
          ) : (
            <div
              className={
                variant === "flags"
                  ? "grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3"
                  : "grid grid-cols-2 gap-1.5 sm:grid-cols-3"
              }
            >
              {filtered.map((opt) => {
                const on = selectedSet.has(opt.value);
                const leading = resolveLeading(opt, variant);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => toggle(opt.value)}
                    className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition-all ${
                      on
                        ? "border-admin-primary/50 bg-admin-primary/15 text-admin-text"
                        : "border-transparent bg-transparent text-admin-text-dim hover:border-admin-border/60 hover:bg-admin-panel/45 hover:text-admin-text"
                    }`}
                  >
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[9px] font-black ${
                        on
                          ? "border-admin-primary bg-admin-primary text-admin-bg"
                          : "border-admin-border/80 bg-admin-bg/40"
                      }`}
                    >
                      {on ? "✓" : ""}
                    </span>
                    {leading ? (
                      <span className="shrink-0 text-base leading-none" aria-hidden>
                        {leading}
                      </span>
                    ) : null}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-semibold leading-tight sm:text-[13px]">
                        {opt.label}
                      </span>
                      {opt.hint && variant === "flags" ? (
                        <span className="block truncate text-[10px] text-admin-text-muted">
                          {opt.hint}
                        </span>
                      ) : null}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Convenience presets for country pickers */
export const COUNTRY_PRESETS: ChipPreset[] = [
  { id: "baltic", label: "Baltic", values: ["EE", "LV", "LT"] },
  {
    id: "eu",
    label: "EU",
    values: [
      "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU",
      "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE",
    ],
  },
  { id: "caucasus", label: "Caucasus", values: ["GE", "AM", "AZ"] },
];

export const LANGUAGE_PRESETS: ChipPreset[] = [
  { id: "app", label: "App locales", values: ["en", "ka", "ru", "ja"] },
  { id: "baltic", label: "Baltic", values: ["et", "lv", "lt"] },
];

export function SphereIcon({ id }: { id: string }): ReactNode {
  const map: Record<string, string> = {
    finance: "💰",
    relationships: "💛",
    energy: "⚡",
    health: "🩺",
    self_realization: "✨",
    environment: "🌿",
    skills: "🎯",
  };
  return map[id] ?? "◆";
}

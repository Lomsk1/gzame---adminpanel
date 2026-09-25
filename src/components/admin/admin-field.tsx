import type { InputHTMLAttributes, TextareaHTMLAttributes, SelectHTMLAttributes, ReactNode } from "react";

type FieldWrapProps = {
  label?: string;
  error?: string;
  hint?: string;
  children: ReactNode;
  className?: string;
};

function FieldWrap({ label, error, hint, children, className = "" }: FieldWrapProps) {
  return (
    <div className={`flex w-full flex-col gap-2 ${className}`}>
      {label ? (
        <label className="block text-xs font-medium text-admin-text-dim tracking-wide leading-none">
          {label}
        </label>
      ) : null}
      {children}
      {error ? <p className="text-xs font-medium text-admin-error">{error}</p> : null}
      {!error && hint ? <p className="text-xs text-admin-text-muted">{hint}</p> : null}
    </div>
  );
}

/** Shared dark control surface — matches card inputs, not bright elevated grey. */
const CONTROL =
  "w-full rounded-xl border bg-admin-panel text-admin-text outline-none transition-colors placeholder:text-admin-text-muted focus:border-admin-primary focus:ring-2 focus:ring-admin-primary/25";

const SELECT_CONTROL =
  `${CONTROL} admin-select [color-scheme:dark] [&_option]:bg-admin-panel [&_option]:text-admin-text [&_optgroup]:bg-admin-panel [&_optgroup]:text-admin-text`;

type AdminInputProps = InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
  error?: string;
  hint?: string;
  wrapClassName?: string;
};

export function AdminInput({
  label,
  error,
  hint,
  className = "",
  wrapClassName = "",
  ...props
}: AdminInputProps) {
  return (
    <FieldWrap label={label} error={error} hint={hint} className={wrapClassName}>
      <input
        {...props}
        className={`${CONTROL} px-3.5 py-2.5 text-sm ${
          error ? "border-admin-error" : "border-admin-border"
        } ${className}`}
      />
    </FieldWrap>
  );
}

type AdminTextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label?: string;
  error?: string;
  hint?: string;
  wrapClassName?: string;
};

export function AdminTextarea({
  label,
  error,
  hint,
  className = "",
  wrapClassName = "",
  ...props
}: AdminTextareaProps) {
  return (
    <FieldWrap label={label} error={error} hint={hint} className={wrapClassName}>
      <textarea
        {...props}
        className={`${CONTROL} px-3.5 py-2.5 text-sm font-mono custom-scrollbar min-h-28 ${
          error ? "border-admin-error" : "border-admin-border"
        } ${className}`}
      />
    </FieldWrap>
  );
}

type AdminSelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label?: string;
  error?: string;
  hint?: string;
  children: ReactNode;
  wrapClassName?: string;
};

export function AdminSelect({
  label,
  error,
  hint,
  className = "",
  wrapClassName = "",
  children,
  ...props
}: AdminSelectProps) {
  return (
    <FieldWrap label={label} error={error} hint={hint} className={wrapClassName}>
      <select
        {...props}
        className={`${SELECT_CONTROL} px-3.5 py-2.5 pr-10 text-sm ${
          error ? "border-admin-error" : "border-admin-border"
        } ${className}`}
      >
        {children}
      </select>
    </FieldWrap>
  );
}

type AdminCheckboxProps = {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
  className?: string;
};

/** Custom checkbox row — matches specialist editor toggle cards (no native browser checkbox). */
export function AdminCheckbox({
  checked,
  onChange,
  label,
  description,
  disabled,
  className = "",
}: AdminCheckboxProps) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`flex w-full items-start gap-3 rounded-xl border px-3.5 py-3 text-left transition-all disabled:cursor-not-allowed disabled:opacity-50 ${
        checked
          ? "border-admin-primary bg-admin-primary/15 shadow-[0_0_0_1px_rgba(var(--admin-primary-rgb),0.25)]"
          : "border-admin-border/70 bg-admin-panel/30 hover:border-admin-border hover:bg-admin-panel/50"
      } ${className}`}
    >
      <span
        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-[11px] font-black transition-colors ${
          checked
            ? "border-admin-primary bg-admin-primary text-admin-bg"
            : "border-admin-border bg-admin-bg/40"
        }`}
      >
        {checked ? "✓" : ""}
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-admin-text leading-snug">{label}</span>
        {description ? (
          <span className="mt-1 block text-xs leading-relaxed text-admin-text-dim">{description}</span>
        ) : null}
      </span>
    </button>
  );
}

import { useRef } from "react";
import { DEFAULT_AVATAR } from "./constants";

interface Props {
  previewUrl: string | null;
  onFileChange: (file: File) => void;
  onClear: () => void;
  title?: string;
  hint?: string;
  uploadLabel?: string;
  resetLabel?: string;
}

export function AvatarUploadField({
  previewUrl,
  onFileChange,
  onClear,
  title = "Profile photo",
  hint = "Square image, at least 400×400. Shown on specialist cards in the app.",
  uploadLabel = "Upload photo",
  resetLabel = "Remove",
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const hasCustom = Boolean(previewUrl && previewUrl !== DEFAULT_AVATAR);

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-dashed border-admin-border/70 bg-admin-bg/25 p-4 sm:flex-row sm:items-center">
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="group relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl border border-admin-primary/35 bg-admin-bg shadow-sm transition-transform hover:scale-[1.02]"
        aria-label={uploadLabel}
      >
        <img
          src={previewUrl || DEFAULT_AVATAR}
          alt=""
          className="h-full w-full object-cover"
          onError={(e) => {
            e.currentTarget.src = DEFAULT_AVATAR;
          }}
        />
        <span className="absolute inset-x-0 bottom-0 bg-black/55 py-1 text-center text-[9px] font-bold uppercase tracking-wide text-white opacity-0 transition-opacity group-hover:opacity-100">
          Change
        </span>
      </button>

      <div className="min-w-0 flex-1 space-y-2">
        <div>
          <p className="text-sm font-semibold text-admin-text">{title}</p>
          <p className="mt-0.5 text-xs leading-relaxed text-admin-text-dim">{hint}</p>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file?.type.startsWith("image/")) onFileChange(file);
          }}
        />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="rounded-lg border border-admin-primary/40 bg-admin-primary/10 px-3.5 py-2 text-xs font-semibold text-admin-primary transition-colors hover:bg-admin-primary/20"
          >
            {uploadLabel}
          </button>
          {hasCustom || previewUrl ? (
            <button
              type="button"
              onClick={onClear}
              className="rounded-lg border border-admin-border px-3.5 py-2 text-xs font-semibold text-admin-text-dim transition-colors hover:border-admin-error/40 hover:text-admin-error"
            >
              {resetLabel}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

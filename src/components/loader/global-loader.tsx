import { useEffect, useRef, useState } from "react";
import { useNavigation } from "react-router";
import { Loader2 } from "lucide-react";
import { useGlobalLoadingStore } from "../../store/ui/loading";
import { useAdminT } from "../../store/locale/locale";

/** Ignore blips shorter than this so fast requests don't flicker the bar. */
const SHOW_DELAY_MS = 150;
/** Long loads also get a "Loading…" pill. */
const PILL_DELAY_MS = 700;
const TRICKLE_MS = 220;
const FINISH_FADE_MS = 320;

/**
 * App-wide loading indicator: top progress bar + delayed pill.
 * Driven by router navigations/submissions and every non-silent API request.
 */
export function GlobalLoader() {
  const { t } = useAdminT();
  const navigation = useNavigation();
  const pending = useGlobalLoadingStore((s) => s.pending);
  const active = pending > 0 || navigation.state !== "idle";

  const [progress, setProgress] = useState(0);
  const [visible, setVisible] = useState(false);
  const [showPill, setShowPill] = useState(false);
  const visibleRef = useRef(false);

  useEffect(() => {
    if (active) {
      const showTimer = window.setTimeout(() => {
        visibleRef.current = true;
        setVisible(true);
        setProgress((p) => (p > 0 && p < 100 ? p : 8));
      }, SHOW_DELAY_MS);
      const pillTimer = window.setTimeout(() => setShowPill(true), PILL_DELAY_MS);
      const trickle = window.setInterval(() => {
        setProgress((p) => (p <= 0 || p >= 100 ? p : p + Math.max(0.6, (90 - p) * 0.08)));
      }, TRICKLE_MS);
      return () => {
        window.clearTimeout(showTimer);
        window.clearTimeout(pillTimer);
        window.clearInterval(trickle);
      };
    }

    setShowPill(false);
    if (!visibleRef.current) {
      setProgress(0);
      return;
    }
    setProgress(100);
    const hideTimer = window.setTimeout(() => {
      visibleRef.current = false;
      setVisible(false);
      setProgress(0);
    }, FINISH_FADE_MS);
    return () => window.clearTimeout(hideTimer);
  }, [active]);

  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px]"
        style={{ opacity: visible && progress < 100 ? 1 : 0, transition: `opacity ${FINISH_FADE_MS}ms ease` }}
      >
        <div
          className="relative h-full overflow-hidden rounded-r-full bg-linear-to-r from-admin-primary to-admin-accent shadow-[0_0_12px_rgba(45,212,191,0.65)]"
          style={{
            width: `${Math.min(progress, 100)}%`,
            transition: progress === 0 ? "none" : "width 220ms ease-out",
          }}
        >
          <div className="absolute inset-0 -translate-x-full animate-[admin-shimmer_1.2s_ease-in-out_infinite] bg-linear-to-r from-transparent via-white/40 to-transparent" />
        </div>
      </div>

      <div
        role="status"
        aria-live="polite"
        className={`pointer-events-none fixed bottom-5 right-5 z-[100] flex items-center gap-2 rounded-full border border-admin-border bg-admin-panel/90 px-3.5 py-2 text-xs font-semibold text-admin-text shadow-[var(--shadow-admin-lg)] backdrop-blur-md transition-all duration-300 ${
          showPill && active ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"
        }`}
      >
        <Loader2 className="h-3.5 w-3.5 animate-spin text-admin-primary" />
        {showPill && active ? t("common.loading") : null}
      </div>
    </>
  );
}

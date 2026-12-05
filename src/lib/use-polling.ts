import { useEffect, useRef } from "react";

const MAX_DELAY = 20_000;

/**
 * Memanggil `run` berkala selama `enabled`. Jeda saat tab tersembunyi (kecuali
 * `background`), langsung menyegarkan saat tab kembali terlihat, dan mundur
 * perlahan saat gagal.
 */
export function usePolling(
  run: () => Promise<unknown>,
  enabled: boolean,
  delay: number,
  background = false,
) {
  const latest = useRef(run);
  useEffect(() => {
    latest.current = run;
  });

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let running = false;
    let wait = delay;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const tick = async () => {
      if (cancelled || running) return;
      if (!background && document.visibilityState === "hidden") {
        timer = setTimeout(tick, delay * 2);
        return;
      }
      running = true;
      try {
        await latest.current();
        wait = delay;
      } catch {
        wait = Math.min(wait * 2, MAX_DELAY);
      }
      running = false;
      if (!cancelled) timer = setTimeout(tick, wait);
    };
    const wake = () => {
      if (document.visibilityState !== "visible" || running) return;
      clearTimeout(timer);
      void tick();
    };

    timer = setTimeout(tick, delay);
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("focus", wake);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("focus", wake);
    };
  }, [enabled, delay, background]);
}

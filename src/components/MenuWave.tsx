import { WAVE_REST, waveLayers } from "./menu-waves";
import s from "@/app/menu/menu.module.css";

/**
 * Tepi ombak sebuah zona di halaman /menu. Bentuk awalnya dirender di server;
 * `menu-motion.ts` menggerakkannya lewat atribut `d` selama terlihat di layar.
 */
export function MenuWave({
  edge,
  phase,
}: {
  edge: "top" | "bottom";
  phase: number;
}) {
  const top = edge === "top";
  const { liquid, crema } = waveLayers(0, WAVE_REST, top, phase);
  return (
    <svg
      className={`${s.wave} ${top ? s.waveTop : s.waveBot}`}
      viewBox="0 0 1000 100"
      preserveAspectRatio="none"
      aria-hidden="true"
      data-menu-wave={edge}
      data-phase={phase}
    >
      {/* Pembulatan Math.sin bisa berbeda tipis antar-mesin JavaScript. */}
      <path
        className={s.crema}
        d={crema}
        data-wave="crema"
        suppressHydrationWarning
      />
      <path
        className={s.liq}
        d={liquid}
        data-wave="liquid"
        suppressHydrationWarning
      />
    </svg>
  );
}

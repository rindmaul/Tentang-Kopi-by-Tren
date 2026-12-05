// Tepi ombak zona espresso di halaman /menu. Fungsi murni: dipakai saat render
// (bentuk awal, juga untuk pengunjung tanpa JavaScript) dan oleh loop animasi.

/** Amplitudo ombak saat halaman diam. */
export const WAVE_REST = 14;
/** Geser fase antar-ombak supaya tepi atas dan bawah tidak kembar. */
export const WAVE_PHASE = 1.7;

const SEGMENTS = 10;

/**
 * Path untuk viewBox 0 0 1000 100. `top` = tepi atas zona (cairan mengisi ke
 * bawah); selain itu tepi bawah (cairan mengisi ke atas).
 */
export function wavePath(t: number, amp: number, top: boolean, shift = 0) {
  const points: Array<[number, number]> = [];
  for (let i = 0; i <= SEGMENTS; i++) {
    const x = (i * 1000) / SEGMENTS;
    points.push([
      x,
      50 +
        shift +
        amp *
          (Math.sin(x * 0.011 + t) * 0.62 +
            Math.sin(x * 0.023 - t * 1.4) * 0.38),
    ]);
  }
  const mid = (a: number, b: number) => ((a + b) / 2).toFixed(1);
  let d = `M0,${points[0][1].toFixed(1)} L${points[1][0] / 2},${mid(points[0][1], points[1][1])}`;
  for (let i = 1; i < SEGMENTS; i++)
    d += ` Q${points[i][0]},${points[i][1].toFixed(1)} ${(points[i][0] + points[i + 1][0]) / 2},${mid(points[i][1], points[i + 1][1])}`;
  d += ` L1000,${points[SEGMENTS][1].toFixed(1)}`;
  return d + (top ? " L1000,101 L0,101 Z" : " L1000,-1 L0,-1 Z");
}

/** Dua lapis satu ombak: cairan zona dan pita crema di belakangnya. */
export function waveLayers(
  t: number,
  amp: number,
  top: boolean,
  phase: number,
) {
  return {
    liquid: wavePath(t + phase, amp, top),
    crema: wavePath(t * 0.82 + phase + 0.9, amp * 1.1, top, top ? -9 : 9),
  };
}

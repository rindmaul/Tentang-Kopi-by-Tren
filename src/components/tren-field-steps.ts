/**
 * Linimasa panggung TREN. Angka = progres scroll panggung (0–1).
 * Dipakai bersama oleh teks (TrenStory, GSAP) dan adegan 3D (tren-field)
 * supaya keduanya selalu sinkron. File ini sengaja tanpa Three.js agar bisa
 * diimpor statis tanpa menambah ukuran bundle awal.
 */
export const TREN_STEPS = {
  /** Teks pembuka memudar keluar. */
  topOut: [0.1, 0.16],
  /** Keterangan auto-switch masuk lalu keluar. */
  switchIn: [0.2, 0.26],
  switchOut: [0.5, 0.55],
  /** Jendela sinar emas tiap menara: mulai masuk, penuh, mulai keluar, hilang. */
  beams: [
    [0.2, 0.24, 0.31, 0.335],
    [0.31, 0.335, 0.4, 0.425],
    [0.4, 0.425, 0.5, 0.54],
  ],
  /** Medan titik menggulung menjadi bola dunia. */
  morph: [0.54, 0.72],
  /** Keterangan "160+ negara" masuk lalu keluar. */
  globeIn: [0.66, 0.73],
  globeOut: [0.87, 0.91],
  /** Kalimat penutup masuk. */
  endIn: [0.92, 0.97],
} as const;

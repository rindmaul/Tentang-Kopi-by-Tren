// Gerak halaman /menu yang mengikuti scroll dan kursor. DOM murni tanpa state
// React: nilai ditulis sebagai custom property dan CSS yang menghitung geraknya
// (pola yang sama dengan HeroStage). Elemen ditandai dengan atribut data-menu-*.
import { waveLayers } from "./menu-waves";

const PAPER_FROM = [242, 236, 226];
const PAPER_TO = [237, 222, 198];
/** Lama `data-in` dipertahankan; lebih panjang dari animasi masuk terlama. */
const REVEAL_MS = 2200;
const REVEAL_STEP_MS = 70;

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export function startMenuMotion(root: HTMLElement): () => void {
  const stops: Array<() => void> = [];
  const stop = () => stops.forEach((fn) => fn());
  const all = <T extends Element = HTMLElement>(selector: string) =>
    Array.from(root.querySelectorAll<T>(selector));

  // Bingkai foto kartu besar: persegi sebesar sisi terpendek area media.
  // Ini tata letak, jadi tetap berjalan saat reduced motion.
  if ("ResizeObserver" in window) {
    const sizes = new ResizeObserver((entries) => {
      for (const { target, contentRect } of entries) {
        const side = Math.floor(
          Math.min(contentRect.width, contentRect.height),
        );
        if (side > 0)
          (target as HTMLElement).style.setProperty("--fs", `${side}px`);
      }
    });
    all("[data-menu-media]").forEach((el) => sizes.observe(el));
    stops.push(() => sizes.disconnect());
  }

  // Lompatan ke tautan jangkar sudah halus lewat `html { scroll-behavior }`
  // di globals.css; di sini hanya gerak yang mengikuti posisi scroll.
  if (!matchMedia("(prefers-reduced-motion: no-preference)").matches)
    return stop;

  // Kartu besar mengikuti kursor.
  if (matchMedia("(hover: hover)").matches) {
    for (const card of all("[data-menu-big]")) {
      const move = (event: MouseEvent) => {
        const rect = card.getBoundingClientRect();
        const x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        const y = ((event.clientY - rect.top) / rect.height) * 2 - 1;
        card.style.setProperty("--mx", x.toFixed(2));
        card.style.setProperty("--my", y.toFixed(2));
      };
      const leave = () => {
        card.style.setProperty("--mx", "0");
        card.style.setProperty("--my", "0");
      };
      card.addEventListener("mousemove", move);
      card.addEventListener("mouseleave", leave);
      stops.push(() => {
        card.removeEventListener("mousemove", move);
        card.removeEventListener("mouseleave", leave);
        card.style.removeProperty("--mx");
        card.style.removeProperty("--my");
      });
    }
  }

  const daylight = root.querySelector<HTMLElement>("[data-menu-daylight]");
  const giant = root.querySelector<HTMLElement>("[data-menu-giant]");
  const fills = all("[data-menu-fill]");
  const waves = all<SVGSVGElement>("svg[data-menu-wave]").map((svg) => ({
    svg,
    top: svg.dataset.menuWave === "top",
    phase: Number(svg.dataset.phase) || 0,
    visible: false,
    liquid: svg.querySelector('[data-wave="liquid"]'),
    crema: svg.querySelector('[data-wave="crema"]'),
  }));

  let frame = 0;
  let dirty = true;
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(tick);
  };
  const invalidate = () => {
    dirty = true;
    schedule();
  };

  // Elemen di sekitar layar: hanya ini yang dihitung paralaksnya.
  const near = new Set<HTMLElement>();
  const nearby = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const el = entry.target as HTMLElement;
        if (entry.isIntersecting) near.add(el);
        else near.delete(el);
      }
      invalidate();
    },
    { rootMargin: "80px 0px" },
  );
  all("[data-menu-par]").forEach((el) => nearby.observe(el));

  const waveWatch = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const wave = waves.find((item) => item.svg === entry.target);
        if (wave) wave.visible = entry.isIntersecting;
      }
      schedule();
    },
    { rootMargin: "200px 0px" },
  );
  waves.forEach((wave) => waveWatch.observe(wave.svg));

  // Muncul saat piksel pertama masuk layar; hanya untuk elemen yang awalnya di
  // bawah lipatan, supaya isi layar pertama tidak berkedip.
  const timers = new Set<number>();
  const reveal = new IntersectionObserver((entries) => {
    let order = 0;
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const el = entry.target as HTMLElement;
      el.style.setProperty("--d", `${Math.min(order++, 5) * REVEAL_STEP_MS}ms`);
      el.dataset.in = "";
      reveal.unobserve(el);
      const timer = window.setTimeout(() => {
        timers.delete(timer);
        delete el.dataset.in;
      }, REVEAL_MS);
      timers.add(timer);
    }
  });
  for (const el of all("[data-menu-reveal]"))
    if (el.getBoundingClientRect().top > window.innerHeight) reveal.observe(el);

  let pageHeight = root.offsetHeight;
  const pageWatch =
    "ResizeObserver" in window
      ? new ResizeObserver(() => {
          pageHeight = root.offsetHeight;
          invalidate();
        })
      : null;
  pageWatch?.observe(root);

  let lastY = -1;
  let lastH = 0;
  let energy = 0;
  let tint = "";

  function tick(now: number) {
    frame = 0;
    const y = window.scrollY;
    const vh = window.innerHeight;
    const dy = lastY < 0 ? 0 : y - lastY;
    if (dirty || y !== lastY || vh !== lastH) {
      dirty = false;
      // Baca semua posisi dulu, baru menulis, supaya tata letak dihitung sekali.
      const fillTops = fills.map((el) => el.getBoundingClientRect());
      const nearRects = Array.from(near, (el) => {
        const rect = el.getBoundingClientRect();
        return [el, rect.top + rect.height / 2] as const;
      });

      // Cahaya bergeser dan kertas menghangat sepanjang halaman.
      const progress = clamp(y / Math.max(1, pageHeight - vh), 0, 1);
      const paper = PAPER_FROM.map((from, i) =>
        Math.round(from + (PAPER_TO[i] - from) * progress),
      ).join(" ");
      if (paper !== tint) {
        tint = paper;
        root.style.setProperty("--paper-rgb", paper);
      }
      daylight?.style.setProperty("--P", progress.toFixed(3));
      daylight?.style.setProperty("--lo", (0.58 - progress * 0.3).toFixed(2));
      giant?.style.setProperty("--gx", `${(-y * 0.14).toFixed(1)}px`);
      // Kata raksasa terisi dari bawah saat naik ke tengah layar.
      fills.forEach((el, i) => {
        const rect = fillTops[i];
        if (rect.bottom < -200 || rect.top > vh + 200) return;
        const fill = clamp((vh * 0.94 - rect.top) / (vh * 0.42), 0, 1);
        el.style.setProperty("--p", fill.toFixed(3));
      });
      for (const [el, center] of nearRects) {
        const offset = clamp(((center - vh / 2) / vh) * -20, -10, 10);
        el.style.setProperty("--py", `${offset.toFixed(1)}px`);
      }
    }
    // Ombak ikut bergolak saat halaman digulir cepat, lalu tenang lagi.
    energy += (Math.min(1, Math.abs(dy) / 45) - energy) * 0.07;
    const active = waves.filter((wave) => wave.visible);
    if (active.length) {
      const t = (now / 1000) * 0.55 + y * 0.0035;
      const amp = 12 + energy * 24;
      for (const wave of active) {
        const { liquid, crema } = waveLayers(t, amp, wave.top, wave.phase);
        wave.liquid?.setAttribute("d", liquid);
        wave.crema?.setAttribute("d", crema);
      }
    }
    lastY = y;
    lastH = vh;
    // Loop berhenti sendiri saat tidak ada ombak di layar dan halaman diam.
    if (active.length || energy > 0.004) schedule();
  }

  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", invalidate);
  schedule();

  stops.push(() => {
    cancelAnimationFrame(frame);
    window.removeEventListener("scroll", schedule);
    window.removeEventListener("resize", invalidate);
    nearby.disconnect();
    waveWatch.disconnect();
    reveal.disconnect();
    pageWatch?.disconnect();
    timers.forEach((timer) => window.clearTimeout(timer));
    // Kembali ke keadaan diam yang ditulis CSS.
    root.style.removeProperty("--paper-rgb");
    daylight?.style.removeProperty("--P");
    daylight?.style.removeProperty("--lo");
    giant?.style.removeProperty("--gx");
    fills.forEach((el) => el.style.removeProperty("--p"));
    all("[data-menu-par]").forEach((el) => el.style.removeProperty("--py"));
    all("[data-in]").forEach((el) => delete el.dataset.in);
  });
  return stop;
}

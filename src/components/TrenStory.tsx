"use client";
import { useEffect, useRef } from "react";
import Image from "next/image";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import s from "./tren-story.module.css";
import { TrenLogo } from "./TrenLogo";
import type { TrenField } from "./tren-field";
import { TREN_STEPS as STEPS } from "./tren-field-steps";

/** Porsi awal linimasa untuk intro logo, dalam satuan progres adegan 3D. */
const INTRO = 0.22;

/**
 * Section TREN: logo TREN besar berkilat, lalu panggung 3D "medan sinyal"
 * yang digerakkan scroll, disusul profil perusahaan. Tata letak statis
 * (tanpa JS / reduced motion) diatur CSS; komponen ini hanya mengaktifkan
 * panggung sticky dan memuat adegan 3D.
 */
export function TrenStory() {
  const root = useRef<HTMLElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const tag = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const node = root.current;
    const fieldHost = host.current;
    if (!node || !fieldHost) return;
    gsap.registerPlugin(ScrollTrigger);
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const state = { p: 0 };
    let field: TrenField | null = null;
    let disposed = false;

    // Three.js baru dimuat saat panggung mendekati layar.
    const observer = new IntersectionObserver(
      async ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        try {
          const { createTrenField } = await import("./tren-field");
          if (disposed) return;
          field = createTrenField(fieldHost, {
            tag: tag.current,
            still: reduced,
          });
          field.setProgress(state.p);
          node.dataset.field = "ready";
        } catch {
          // Tanpa WebGL teks tetap tampil di atas latar polos.
          node.dataset.field = "off";
        }
      },
      { rootMargin: "600px" },
    );
    observer.observe(node);

    const mm = gsap.matchMedia();
    mm.add(
      "(prefers-reduced-motion: no-preference)",
      () => {
        node.dataset.motion = "active";
        const q = gsap.utils.selector(node);
        const tl = gsap.timeline({
          defaults: { ease: "none" },
          scrollTrigger: {
            trigger: node,
            start: "top top",
            end: "bottom bottom",
            scrub: 0.6,
            invalidateOnRefresh: true,
          },
        });
        // Hanya opacity + transform: teks tetap terbaca pembaca layar.
        const enter = (step: string, from: number, to: number) =>
          tl.fromTo(
            q(`[data-step="${step}"]`),
            { opacity: 0, y: 28 },
            { opacity: 1, y: 0, duration: to - from },
            from,
          );
        const leave = (step: string, from: number, to: number) =>
          tl.to(
            q(`[data-step="${step}"]`),
            { opacity: 0, y: -28, duration: to - from },
            from,
          );
        const narrow = () => window.innerWidth < 880;

        // Intro: logo besar di tengah, lalu mengecil ke atas judul sementara
        // medan sinyal dan teks pembuka muncul.
        tl.to(q("[data-tren-tagline]"), { autoAlpha: 0, duration: 0.04 }, 0.03)
          .fromTo(
            q("[data-tren-logo]"),
            { y: 0, scale: 1 },
            {
              y: () => (narrow() ? "-38svh" : "-36svh"),
              scale: () => (narrow() ? 0.4 : 0.2),
              duration: 0.13,
              ease: "power2.inOut",
            },
            0.05,
          )
          .fromTo(
            q("[data-tren-field]"),
            { opacity: 0 },
            { opacity: 1, duration: 0.12 },
            0.08,
          );
        enter("top", 0.14, 0.2);

        // Adegan 3D dan teksnya, digeser setelah intro.
        tl.to(
          state,
          { p: 1, duration: 1, onUpdate: () => field?.setProgress(state.p) },
          INTRO,
        );
        const at = ([from, to]: readonly number[]) =>
          [INTRO + from, INTRO + to] as const;
        leave("top", ...at(STEPS.topOut));
        tl.to(
          q("[data-tren-logo]"),
          { opacity: 0, duration: STEPS.topOut[1] - STEPS.topOut[0] },
          INTRO + STEPS.topOut[0],
        );
        enter("switch", ...at(STEPS.switchIn));
        leave("switch", ...at(STEPS.switchOut));
        enter("globe", ...at(STEPS.globeIn));
        leave("globe", ...at(STEPS.globeOut));
        enter("end", ...at(STEPS.endIn));
        tl.fromTo(
          q("[data-tren-shade]"),
          { opacity: 0 },
          { opacity: 1, duration: 0.07 },
          INTRO + STEPS.switchIn[0] - 0.03,
        );
        return () => {
          delete node.dataset.motion;
        };
      },
      root,
    );

    return () => {
      disposed = true;
      observer.disconnect();
      mm.revert();
      field?.dispose();
      delete node.dataset.field;
    };
  }, []);

  return (
    <div className={s.chapter}>
      <section
        id="tren"
        className={s.stage}
        ref={root}
        aria-labelledby="tren-title"
      >
        <div className={s.pin}>
          <div
            className={s.field}
            ref={host}
            data-tren-field
            aria-hidden="true"
          />
          <div className={s.shade} data-tren-shade aria-hidden="true" />
          <div className={s.logo} data-tren-logo>
            <TrenLogo titleId="tren-title" />
          </div>
          <div className={`${s.block} ${s.top}`} data-step="top">
            <h3>Koneksi yang membaca sekitar.</h3>
            <p className={s.lead}>
              Self-Thinking Technology mencari sinyal terkuat di sekitar
              perangkat, lalu berpindah sendiri.
            </p>
          </div>
          <div className={`${s.block} ${s.side}`} data-step="switch">
            <p className={s.label}>Auto-switch multi-provider</p>
            <h3>Saat satu jaringan melemah, TREN sudah berpindah.</h3>
            <p>
              Perangkat memilih sinyal terkuat secara otomatis, tanpa langkah
              tambahan dari pengguna.
            </p>
          </div>
          <p className={`${s.label} ${s.tag}`} ref={tag} aria-hidden="true">
            Sinyal terkuat
          </p>
          <div className={`${s.block} ${s.side}`} data-step="globe">
            <p className={s.number}>
              <strong>160+</strong> negara
            </p>
            <p>
              Satu perangkat, tanpa kartu SIM, dengan sinyal 5G terkuat yang
              dikunci otomatis.
            </p>
          </div>
          <div className={`${s.block} ${s.side} ${s.closing}`} data-step="end">
            <h3>
              Lebih dari modem.
              <br />
              Platform yang menembus batas.
            </h3>
            <p className={`${s.label} ${s.company}`}>
              PT TREN Global Teknologi <span aria-hidden="true">→</span> PT TREN
              World Technology, 2026
            </p>
          </div>
        </div>
      </section>
      <section
        id="profil-tren"
        className={s.profile}
        aria-label="Profil perusahaan TREN"
      >
        <div className={s.companyProfile}>
          <div className={s.companyMark}>
            <Image
              src="/images/TREN_LOGO_transparent_hires.png"
              width={3000}
              height={3000}
              alt="Logo TREN"
            />
          </div>
          <div className={s.companyCopy}>
            <p className={s.plainLabel}>APA ITU TREN</p>
            <h3>TREN World Technology</h3>
            <p>
              TREN adalah perusahaan teknologi asal Indonesia, berdiri sejak
              akhir 2020 di bawah PT TREN World Technology, yang menghadirkan
              solusi internet tanpa kartu SIM lewat teknologi auto-switch
              multi-provider. Perangkatnya otomatis mengunci sinyal 5G terkuat
              di 160+ negara.
            </p>
            <p>
              Sejak produk pertamanya, TREN MOBILE GT-1 (2021), TREN terus
              berinovasi lewat TREN HOME, TREN LITE, dan TREN MOBILE GT-2, kini
              melangkah ke pasar global sebagai TREN World Technology.
            </p>
          </div>
        </div>
        <div className={s.purposeGrid}>
          <article>
            <p className={s.plainLabel}>VISI</p>
            <h3>Terhubung tanpa batas.</h3>
            <p>
              Konektivitas global yang mudah, pertumbuhan wirausaha yang
              berdampak, dan akses menuju kesejahteraan bagi lebih banyak orang.
            </p>
          </article>
          <article>
            <p className={s.plainLabel}>MISI</p>
            <h3>Inovasi yang berdampak.</h3>
            <p>
              Mengembangkan teknologi dan sumber daya manusia berlandaskan nilai
              IMPACT untuk membentuk pemimpin yang memberi dampak nyata.
            </p>
          </article>
        </div>
      </section>
    </div>
  );
}

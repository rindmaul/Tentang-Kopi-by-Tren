"use client";
import { useEffect, useRef } from "react";
import Image from "next/image";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import s from "../app/tren-chapter.module.css";

export function TrenStory() {
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const mm = gsap.matchMedia();
    mm.add(
      "(prefers-reduced-motion: no-preference)",
      () => {
        const node = root.current;
        if (!node) return;
        node.dataset.motion = "active";
        const q = gsap.utils.selector(node);
        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: node,
            start: "top top",
            end: "bottom bottom",
            scrub: 0.6,
            invalidateOnRefresh: true,
          },
        });
        tl.fromTo(
          q("[data-tren-word]"),
          { y: 0, scale: 1 },
          { y: "-31svh", scale: 0.32, duration: 0.45, ease: "power2.inOut" },
          0.15,
        ).fromTo(
          q("[data-tren-profile]"),
          { autoAlpha: 0, y: 28 },
          { autoAlpha: 1, y: 0, duration: 0.32 },
          0.4,
        );
        return () => {
          delete node.dataset.motion;
        };
      },
      root,
    );
    return () => mm.revert();
  }, []);
  return (
    <div className={s.chapter}>
      <section
        id="tren"
        className={s.story}
        ref={root}
        aria-labelledby="tren-title"
      >
        <div className={s.storyStage}>
          <h2 id="tren-title" className={s.word} data-tren-word>
            <Image
              src="/images/TREN-logo-HD-transparent.png"
              width={4686}
              height={1308}
              alt="TREN"
              priority
            />
          </h2>
          <div className={s.profile} data-tren-profile>
            <p className={s.label}>
              YOUR INTERNET SOLUTION AND FINANCIAL SOLUTION
            </p>
            <h3>
              Lebih dari modem.
              <br />
              Platform yang menembus batas.
            </h3>
            <p>
              Koneksi membuka kesempatan. Sejak akhir 2020, TREN menghubungkan
              manusia dengan peluang melalui teknologi dan ekosistem bisnis yang
              tumbuh bersama.
            </p>
            <p className={s.company}>
              PT TREN GLOBAL TEKNOLOGI <span aria-hidden="true">→</span> PT TREN
              WORLD TECHNOLOGY, 2026.
            </p>
          </div>
        </div>
      </section>
      <section className={s.profileDetails} aria-label="Profil perusahaan TREN">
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
            <p className={s.label}>APA ITU TREN</p>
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
            <p className={s.label}>VISI</p>
            <h3>Terhubung tanpa batas.</h3>
            <p>
              Konektivitas global yang mudah, pertumbuhan wirausaha yang
              berdampak, dan akses menuju kesejahteraan bagi lebih banyak orang.
            </p>
          </article>
          <article>
            <p className={s.label}>MISI</p>
            <h3>Inovasi yang berdampak.</h3>
            <p>
              Mengembangkan teknologi dan sumber daya manusia berlandaskan nilai
              IMPACT untuk membentuk pemimpin yang memberi dampak nyata.
            </p>
          </article>
        </div>
        <div className={s.technology}>
          <div className={s.technologyCopy}>
            <p className={s.label}>SELF-THINKING TECHNOLOGY</p>
            <h3>Koneksi yang membaca sekitar.</h3>
            <p>
              Saat kondisi jaringan berubah, TREN mencari opsi yang paling kuat
              agar koneksi tetap terasa lancar tanpa langkah tambahan dari
              pengguna.
            </p>
            <div className={s.techTags}>
              <span>Tanpa kartu SIM</span>
              <span>Auto-switch</span>
              <span>Multi-provider</span>
              <span>160+ negara</span>
            </div>
          </div>
          <div className={s.networkVisual} aria-hidden="true">
            <span className={s.networkOrbit} />
            <span className={s.networkOrbit} />
            <span className={s.networkOrbit} />
            <span className={s.networkCore}>
              <Image
                src="/images/TREN_LOGO_transparent_hires.png"
                width={3000}
                height={3000}
                alt=""
              />
            </span>
            <span className={s.networkNode} />
            <span className={s.networkNode} />
            <span className={s.networkNode} />
          </div>
        </div>
      </section>
    </div>
  );
}

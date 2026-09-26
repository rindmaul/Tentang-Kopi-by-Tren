"use client";
import { useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import s from "../app/coffee-scene.module.css";

export function CoffeeJourney() {
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const mm = gsap.matchMedia();
    mm.add({ mobile: "(max-width:767px)", desktop: "(min-width:768px)", reduce: "(prefers-reduced-motion:reduce)" }, (ctx) => {
      const node = root.current;
      if (!node || ctx.conditions?.reduce) return;
      const mobile = !!ctx.conditions?.mobile;
      node.dataset.motion = "active";
      const q = gsap.utils.selector(node);
      // One scene and one stream: the garden never hands off to a second pour.
      const tl = gsap.timeline({scrollTrigger:{trigger:node,start:"top top",end:"bottom bottom",scrub:0.65,invalidateOnRefresh:true}});
      tl.fromTo(q("[data-landscape]"), {opacity:1,y:0}, {opacity:0,y:mobile?-55:-100,duration:0.46},0.38)
        .fromTo(q("[data-garden-copy]"), {opacity:1,y:0}, {opacity:0,y:-20,duration:0.18},0.30)
        .fromTo(q("[data-stream]"), {scaleY:0.08,opacity:0,x:0}, {scaleY:1,opacity:1,duration:0.42,ease:"power1.in"},0.04)
        .fromTo(q("[data-cup]"), {y:mobile?180:330,scale:0.52,rotation:-14,opacity:0}, {y:0,scale:1,rotation:0,opacity:1,duration:0.40},0.42)
        .fromTo(q("[data-bean]"), {scale:0,opacity:0}, {scale:1,opacity:1,stagger:0.018,duration:0.20},0.58)
        .fromTo(q("[data-art]"), {x:0,y:0,scale:1}, {x:mobile?0:"-22vw",y:mobile?"-13vh":0,scale:mobile?0.78:0.9,duration:0.28},0.84)
        .to(q("[data-stream]"), {x:mobile?0:"-22vw",opacity:0.65,duration:0.28},0.84)
        .fromTo(q("[data-copy]"), {autoAlpha:0,y:30}, {autoAlpha:1,y:0,duration:0.24},0.99);
      return () => { delete node.dataset.motion; };
    }, root);
    return () => mm.revert();
  }, []);
  return <section ref={root} id="kopi" className={s.journey} aria-labelledby="coffee-title">
    <div className={s.stage}>
      <div className={s.landscape} data-landscape>
        <Image src="/images/coffee-landscape.png" alt="Lanskap kebun kopi bergaya pixel art dengan pegunungan dan kereta" fill sizes="100vw" className={s.landscapeImage}/>
        <div className={s.landscapeShade}/>
        <div className={s.landscapeCopy} data-garden-copy><p>TENTANG KOPI BY TREN</p><h2 id="landscape-title">Kopi untuk<br/>hari yang<br/><em>lebih baik.</em></h2></div>
        <p className={s.landscapeNote} data-garden-copy>Dari koneksi, menjadi percakapan.<br/>Dari secangkir kopi, menjadi cerita.<br/>Selamat datang di Tentang Kopi.</p>
      </div>
      <div className={s.stream} data-stream aria-hidden="true"/>
      <div className={s.productScene}>
        <div className={s.art} data-art>
          <Image src="/images/tentang-kopi-splash.png" alt="Cup es kopi Tentang Kopi dikelilingi splash kopi" fill sizes="(max-width:767px) 100vw, 65vw" className={s.cup} data-cup/>
          {Array.from({length:8},(_,i)=><i key={i} data-bean aria-hidden="true" className={s.bean} style={{left:`${8+(i*31)%85}%`,top:`${8+(i*23)%77}%`,rotate:`${i*43}deg`}}/>)}
        </div>
        <div className={s.copy} data-copy><p className={s.label}>TENTANG KOPI</p><h2 id="coffee-title">Rasa yang<br/>menggerakkan<br/><em>cerita.</em></h2><p>Lebih dari secangkir kopi. Ada waktu untuk diri sendiri, percakapan yang hangat, dan pertemuan yang ingin diulang.</p><Link href="#rasa">Temukan pilihan rasa ↓</Link></div>
        <p className={s.corner}>KOPI, PERTEMUAN,<br/>DAN PERCAKAPAN.</p>
      </div>
    </div>
  </section>;
}

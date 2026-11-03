"use client";

import { useEffect, useRef, useState } from "react";
import s from "../app/tren-background.module.css";

type Scene = "tren" | "produk" | "kemitraan" | "off";
type Node = { x: number; y: number; vx: number; vy: number; gold: boolean };

const BASE_NODES = 38;
const PARTNER_NODES = 16;

export function TrenBackground({ forceScene }: { forceScene?: Scene } = {}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [observedScene, setObservedScene] = useState<Scene>("off");
  const [introReady, setIntroReady] = useState(Boolean(forceScene));
  const scene = forceScene ?? observedScene;

  useEffect(() => {
    if (forceScene) return;
    const sections: Array<[string, Scene]> = [
      ["beranda", "off"],
      ["tren", "tren"],
      ["produk-tren", "produk"],
      ["kemitraan", "kemitraan"],
      ["kopi", "off"],
    ];
    const targets = sections.flatMap(([id, nextScene]) => {
      const element = document.getElementById(id);
      return element ? [{ element, nextScene }] : [];
    });
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (!visible) return;
        const target = targets.find(
          ({ element }) => element === visible.target,
        );
        if (target) setObservedScene(target.nextScene);
      },
      { rootMargin: "-35% 0px -35% 0px", threshold: 0 },
    );
    targets.forEach(({ element }) => observer.observe(element));
    return () => observer.disconnect();
  }, [forceScene]);

  useEffect(() => {
    if (forceScene) return;
    const section = document.getElementById("tren");
    if (!section) return;
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const initialFrame = reducedMotion
      ? requestAnimationFrame(() => setIntroReady(true))
      : 0;
    let lastValue = reducedMotion;
    const update = () => {
      if (reducedMotion) return;
      const rect = section.getBoundingClientRect();
      const scrollableDistance = rect.height - window.innerHeight;
      const progress =
        scrollableDistance > 0 ? -rect.top / scrollableDistance : 0;
      // Match the point where the wordmark starts its shrink animation.
      const nextValue = progress >= 0.15;
      if (nextValue !== lastValue) {
        lastValue = nextValue;
        setIntroReady(nextValue);
      }
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      cancelAnimationFrame(initialFrame);
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [forceScene]);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const context = element.getContext("2d");
    if (!context) return;

    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const nodes: Node[] = Array.from(
      { length: BASE_NODES + PARTNER_NODES },
      (_, index) => ({
        x: Math.random(),
        y: Math.random(),
        vx: (Math.random() - 0.5) * 0.00012,
        vy: (Math.random() - 0.5) * 0.00012,
        gold: index >= BASE_NODES || index % 5 === 0,
      }),
    );
    let frame = 0;
    let partnerProgress = 0;
    let particleOpacity = 0.85;

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      element.width = Math.floor(window.innerWidth * ratio);
      element.height = Math.floor(window.innerHeight * ratio);
      element.style.width = `${window.innerWidth}px`;
      element.style.height = `${window.innerHeight}px`;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    const draw = () => {
      const width = window.innerWidth;
      const height = window.innerHeight;
      const mode = document.body.dataset.trenScene || "off";
      const targetOpacity =
        mode === "produk" ? 0.35 : mode === "off" ? 0 : 0.85;
      const targetPartners = mode === "kemitraan" ? 1 : 0;
      particleOpacity += (targetOpacity - particleOpacity) * 0.045;
      partnerProgress += (targetPartners - partnerProgress) * 0.04;
      context.clearRect(0, 0, width, height);
      if (particleOpacity < 0.01) return;

      const activeCount =
        BASE_NODES + Math.round(PARTNER_NODES * partnerProgress);
      const maxDistance = Math.min(155, width * 0.12);
      for (let index = 0; index < activeCount; index += 1) {
        const node = nodes[index];
        if (!reduceMotion) {
          node.x += node.vx;
          node.y += node.vy;
          if (node.x < -0.05 || node.x > 1.05) node.vx *= -1;
          if (node.y < -0.05 || node.y > 1.05) node.vy *= -1;
        }
        for (let next = index + 1; next < activeCount; next += 1) {
          const other = nodes[next];
          const dx = (node.x - other.x) * width;
          const dy = (node.y - other.y) * height;
          const distance = Math.hypot(dx, dy);
          if (distance > maxDistance) continue;
          const goldLink = node.gold && other.gold;
          const alpha =
            (1 - distance / maxDistance) *
            particleOpacity *
            (goldLink ? 0.32 : 0.18);
          context.beginPath();
          context.moveTo(node.x * width, node.y * height);
          context.lineTo(other.x * width, other.y * height);
          context.strokeStyle = goldLink
            ? `rgba(201,162,74,${alpha})`
            : `rgba(185,192,198,${alpha})`;
          context.lineWidth = goldLink ? 1 : 0.65;
          context.stroke();
        }
      }
      for (let index = 0; index < activeCount; index += 1) {
        const node = nodes[index];
        const gold = node.gold;
        const x = node.x * width;
        const y = node.y * height;
        const alpha = particleOpacity * (gold ? 0.85 : 0.62);
        if (gold) {
          const glow = context.createRadialGradient(x, y, 0, x, y, 16);
          glow.addColorStop(0, `rgba(201,162,74,${alpha})`);
          glow.addColorStop(1, "rgba(201,162,74,0)");
          context.fillStyle = glow;
          context.fillRect(x - 16, y - 16, 32, 32);
        }
        context.beginPath();
        context.arc(x, y, gold ? 2.6 : 1.7, 0, Math.PI * 2);
        context.fillStyle = gold
          ? `rgba(201,162,74,${alpha})`
          : `rgba(185,192,198,${alpha})`;
        context.fill();
      }
    };
    const loop = () => {
      draw();
      if (!reduceMotion) frame = requestAnimationFrame(loop);
    };
    resize();
    loop();
    window.addEventListener("resize", resize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
    };
  }, []);

  useEffect(() => {
    document.body.dataset.trenScene = scene;
    return () => {
      delete document.body.dataset.trenScene;
    };
  }, [scene]);

  return (
    <div
      className={s.background}
      data-scene={scene}
      data-intro-ready={introReady}
      aria-hidden="true"
    >
      <div className={s.grid} />
      <canvas ref={canvas} className={s.particles} />
      <div className={s.globe}>
        <i className={s.globeRing} />
        <i className={s.globeRing} />
        <i className={s.globeRing} />
        <i className={s.globeRing} />
        <i className={s.equator} />
        <b className={s.globeNode} />
        <b className={s.globeNode} />
        <b className={s.globeNode} />
        <b className={s.globeNode} />
      </div>
    </div>
  );
}

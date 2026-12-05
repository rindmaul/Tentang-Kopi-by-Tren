"use client";

import { useEffect, useRef } from "react";
import { ritualSvg } from "./ritual-scene";
import s from "./coffee-ritual.module.css";

const STEPS = [
  ["Biji Kopi", "Awal dari karakter secangkir kopi."],
  ["Giling", "Membuka aroma sebelum diseduh."],
  ["Seduh", "Saat air dan kopi bertemu."],
  ["Nikmati", "Sisakan waktu untuk satu tegukan lagi."],
] as const;

const NAMES = ["Biji Kopi", "Giling", "Seduh", "Nikmati"];
const STOPS = [0.05, 0.33, 0.58, 0.86];

function clamp(value: number, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value));
}

function lerp(from: number, to: number, progress: number) {
  return from + (to - from) * progress;
}

function easeInOut(progress: number) {
  return progress < 0.5
    ? 4 * progress * progress * progress
    : 1 - Math.pow(-2 * progress + 2, 3) / 2;
}

function easeOut(progress: number) {
  return 1 - Math.pow(1 - progress, 3);
}

function segment(progress: number, from: number, to: number) {
  return clamp((progress - from) / (to - from));
}

function easeSegment(progress: number, from: number, to: number) {
  return easeInOut(segment(progress, from, to));
}

function random(index: number) {
  const value = Math.sin(index * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

function reduceStepIndex(progress: number) {
  if (progress < (STOPS[0] + STOPS[1]) / 2) return 0;
  if (progress < (STOPS[1] + STOPS[2]) / 2) return 1;
  if (progress < (STOPS[2] + STOPS[3]) / 2) return 2;
  return 3;
}

export function CoffeeRitual() {
  const root = useRef<HTMLElement>(null);
  const svgHost = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const section = root.current;
    const host = svgHost.current;
    if (!section || !host) return;

    // Efek bisa dijalankan dua kali di StrictMode. Reset markup SVG agar
    // elemen dekoratif yang dibuat JavaScript tidak menumpuk.
    host.innerHTML = ritualSvg;

    const svg = host.querySelector<SVGSVGElement>("#svg");
    if (!svg) return;

    const NS = "http://www.w3.org/2000/svg";
    const get = (id: string) => {
      const node = svg.querySelector(`#${id}`);
      if (!node) throw new Error(`Elemen ritual tidak ditemukan: ${id}`);
      return node as SVGElement;
    };
    const getLayout = <T extends HTMLElement>(name: string) => {
      const node = section.querySelector<T>(`[data-ritual="${name}"]`);
      if (!node) throw new Error(`Elemen ritual tidak ditemukan: ${name}`);
      return node;
    };
    const make = (
      tag: string,
      attrs: Record<string, string | number>,
      parent: Element,
    ) => {
      const node = document.createElementNS(NS, tag);
      for (const [key, value] of Object.entries(attrs)) {
        node.setAttribute(key, String(value));
      }
      parent.appendChild(node);
      return node;
    };
    const transform = (element: SVGElement, value: string) => {
      element.setAttribute("transform", value);
    };
    const points = (...values: number[]) =>
      values.map((value) => value.toFixed(1)).join(" ");

    // Posisi dunia: dripper berada di sini pada tiap adegan.
    const UX2 = 1262;
    const UX3 = 1840;
    const UX4 = 2780;

    // ---------- Dekorasi SVG ----------
    const planks = get("planks");
    for (let x = -400; x < 3600; x += 170) {
      make("line", { x1: x, y1: 478, x2: x, y2: 610 }, planks);
    }

    const pileBeans: Array<{
      element: SVGElement;
      x: number;
      y: number;
      rotation: number;
      speed: number;
      direction: number;
    }> = [];
    let beanIndex = 0;
    for (let y = 104; y < 262; y += 13) {
      const left = -175 + (y - 70) * (40 / 135);
      const right = -45 - (y - 70) * (40 / 135);
      const count = Math.max(2, Math.floor((right - left) / 19));
      for (let column = 0; column < count; column++) {
        const x =
          left +
          12 +
          column * ((right - left - 24) / Math.max(1, count - 1)) +
          (random(beanIndex) - 0.5) * 5;
        pileBeans.push({
          element: make("use", { href: "#bean" }, get("pile")),
          x,
          y: y + (random(beanIndex + 9) - 0.5) * 5,
          rotation: random(beanIndex + 4) * 180 - 90,
          speed: 0.86 + random(beanIndex + 2) * 0.28,
          direction: random(beanIndex + 6) > 0.5 ? 1 : -1,
        });
        beanIndex++;
      }
    }

    const flyData = [
      {
        startX: 410,
        startY: 255,
        startScale: 2.5,
        startRotation: -22,
        endX: -112,
        endY: 128,
        from: 0.165,
        to: 0.245,
        direction: 1,
      },
      {
        startX: 530,
        startY: 150,
        startScale: 0.62,
        startRotation: 28,
        endX: -134,
        endY: 146,
        from: 0.172,
        to: 0.243,
        direction: -1,
      },
      {
        startX: 548,
        startY: 360,
        startScale: 0.55,
        startRotation: -42,
        endX: -92,
        endY: 142,
        from: 0.178,
        to: 0.244,
        direction: 1,
      },
      {
        startX: 318,
        startY: 112,
        startScale: 0.5,
        startRotation: 64,
        endX: -122,
        endY: 168,
        from: 0.184,
        to: 0.245,
        direction: -1,
      },
      {
        startX: 588,
        startY: 255,
        startScale: 0.45,
        startRotation: 10,
        endX: -100,
        endY: 166,
        from: 0.19,
        to: 0.246,
        direction: 1,
      },
    ].map((data) => {
      const wrap = make("g", {}, get("flyers"));
      const use = make("use", { href: "#bean" }, wrap);
      return { ...data, wrap, use, clipped: false };
    });

    const burr = get("burr");
    let burrPath = "";
    const teeth = 16;
    for (let index = 0; index < teeth * 2; index++) {
      const angle = (index * Math.PI) / teeth;
      const radius = index % 2 ? 15.5 : 21;
      burrPath +=
        (index ? "L" : "M") +
        (Math.cos(angle) * radius).toFixed(1) +
        " " +
        (Math.sin(angle) * radius).toFixed(1) +
        " ";
    }
    make("path", { d: `${burrPath}Z`, fill: "#9a7a52" }, burr);
    make("circle", { r: 11, fill: "#5d4630" }, burr);
    for (let index = 0; index < 3; index++) {
      const angle = (index * Math.PI * 2) / 3;
      make(
        "line",
        {
          x1: Math.cos(angle) * 3,
          y1: Math.sin(angle) * 3,
          x2: Math.cos(angle) * 10,
          y2: Math.sin(angle) * 10,
          stroke: "#2a1b10",
          "stroke-width": 2.4,
          "stroke-linecap": "round",
        },
        burr,
      );
    }
    make("circle", { r: 3.2, fill: "#d3a96c" }, burr);

    const grounds: SVGElement[] = [];
    for (let index = 0; index < 14; index++) {
      grounds.push(
        make(
          "circle",
          { r: 1.3 + (index % 3) * 0.5, fill: "#4a2a17" },
          get("grounds"),
        ),
      );
    }
    const puffs: SVGElement[] = [];
    for (let index = 0; index < 6; index++) {
      puffs.push(make("circle", { r: 2, fill: "#6b4428" }, get("puffs")));
    }
    const aroma = [-16, 0, 16].map((x) => ({
      x,
      element: make(
        "path",
        { d: "M0 0 C -7 -12, 7 -24, 0 -38 S -5 -58, 2 -70" },
        get("aroma"),
      ),
    }));

    const steamMug = [-16, 0, 16].map((x) => ({
      x,
      element: make(
        "path",
        { d: "M0 0 C -7 -12, 7 -24, 0 -38 S -5 -58, 2 -70" },
        get("steamMug"),
      ),
    }));
    const steamCone = [-18, 0, 18].map((x) => ({
      x,
      element: make(
        "path",
        { d: "M0 0 C -7 -12, 7 -24, 0 -38 S -5 -58, 2 -70" },
        get("steamCones"),
      ),
    }));

    const background = get("bg");
    make(
      "rect",
      { x: 0, y: 262, width: 1900, height: 5, fill: "#3d2818", opacity: 0.85 },
      background,
    );
    for (let x = 20, index = 0; x < 1880; index++) {
      const width = 16 + random(index) * 22;
      const height = 22 + random(index + 50) * 38;
      make(
        "rect",
        {
          x,
          y: 262 - height,
          width,
          height,
          rx: 4,
          fill: index % 3 ? "#41291a" : "#523624",
          opacity: 0.8,
        },
        background,
      );
      x += width + 8 + random(index + 9) * 16;
    }
    [190, 640, 1080, 1520].forEach((x) => {
      make(
        "circle",
        { cx: x, cy: 150, r: 130, fill: "url(#gLamp)" },
        background,
      );
      make(
        "path",
        {
          d: `M ${x - 34} 128 L ${x + 34} 128 L ${x + 120} 380 L ${x - 120} 380 Z`,
          fill: "url(#gBeam)",
        },
        background,
      );
      make(
        "line",
        {
          x1: x,
          y1: 0,
          x2: x,
          y2: 92,
          stroke: "#3d2917",
          "stroke-width": 2,
        },
        background,
      );
      make(
        "path",
        {
          d: `M ${x - 36} 128 Q ${x - 36} 94 ${x} 90 Q ${x + 36} 94 ${x + 36} 128 Z`,
          fill: "#4a3020",
        },
        background,
      );
      make(
        "ellipse",
        { cx: x, cy: 128, rx: 36, ry: 5, fill: "#ffdca0", opacity: 0.95 },
        background,
      );
    });
    for (let index = 0; index < 16; index++) {
      make(
        "circle",
        {
          cx: 40 + random(index + 3) * 1800,
          cy: 70 + random(index + 8) * 190,
          r: 10 + random(index) * 24,
          fill: "#ffd9a0",
          opacity: 0.06 + random(index + 1) * 0.08,
        },
        background,
      );
    }

    const motes = Array.from({ length: 18 }, (_, index) => ({
      element: make(
        "circle",
        { r: 0.8 + random(index) * 1.8, fill: "#ffe2b0" },
        get("fg"),
      ),
      x: random(index + 20) * 900,
      y: random(index + 30) * 700,
      speed: 4 + random(index + 40) * 9,
      phase: random(index + 7) * 6,
    }));

    // ---------- Referensi elemen ----------
    const el = {
      world: get("world"),
      background: get("bg"),
      glows: get("glows"),
      dose: get("dose"),
      doseBar: get("doseBar"),
      dial: get("dial"),
      led: get("led"),
      burr: get("burr"),
      burrBlur: get("burrBlur"),
      grinderStream: get("gStream"),
      dripper: get("dripper"),
      mound: get("mound"),
      coffee: get("coffee"),
      surface: get("surface"),
      drip: get("drip"),
      unit: get("unit"),
      unitShadow: get("unitShadow"),
      baristaSleeve: get("bSleeve"),
      baristaForearm: get("bFore"),
      baristaHand: get("bHand"),
      kettle: get("kettle"),
      pourStream: get("stream"),
      pourHalo: get("streamHalo"),
      customerSleeve: get("cSleeve"),
      customerHand: get("cHand"),
      head: get("head"),
      eyeOpen: get("eyeOpen"),
      eyeShut: get("eyeShut"),
      blush: get("blush"),
      smile: get("smile"),
      sparks: get("sparks"),
    };
    const glowElements = Array.from(el.glows.children);
    const stepButtons = Array.from(
      section.querySelectorAll<HTMLButtonElement>("[data-step]"),
    );

    const placeStage = () => {
      if (window.matchMedia("(max-width: 820px)").matches) {
        stageSlot.appendChild(stage);
      } else {
        stageWrap.appendChild(stage);
      }
      layout();
    };
    const barElements = Array.from(
      getLayout<HTMLDivElement>("bars").children,
    ) as HTMLElement[];
    const steps = getLayout<HTMLOListElement>("steps");
    const rail = getLayout<HTMLDivElement>("rail");
    const railFill = getLayout<HTMLElement>("railFill");
    const dot = getLayout<HTMLSpanElement>("dot");
    const stageSlot = getLayout<HTMLElement>("stageSlot");
    const stageWrap = getLayout<HTMLElement>("stageWrap");
    const stage = getLayout<HTMLElement>("stage");
    const count = getLayout<HTMLSpanElement>("cnt");
    const label = getLayout<HTMLSpanElement>("lab");

    // ---------- Lengan dua ruas ----------
    function inverseKinematics(
      startX: number,
      startY: number,
      targetX: number,
      targetY: number,
      firstLength: number,
      secondLength: number,
      bend: number,
    ) {
      let deltaX = targetX - startX;
      let deltaY = targetY - startY;
      let distance = Math.hypot(deltaX, deltaY);
      const max = firstLength + secondLength - 0.5;
      const min = Math.abs(firstLength - secondLength) + 0.5;
      if (distance > max) {
        const scale = max / distance;
        deltaX *= scale;
        deltaY *= scale;
        distance = max;
      }
      if (distance < min) distance = min;
      const angle = Math.atan2(deltaY, deltaX);
      const offset = Math.acos(
        clamp(
          (firstLength * firstLength +
            distance * distance -
            secondLength * secondLength) /
            (2 * firstLength * distance),
          -1,
          1,
        ),
      );
      const elbowAngle = angle + bend * offset;
      return {
        elbowX: startX + Math.cos(elbowAngle) * firstLength,
        elbowY: startY + Math.sin(elbowAngle) * firstLength,
        handX: startX + deltaX,
        handY: startY + deltaY,
      };
    }

    // ---------- Render ----------
    let currentIndex = -1;
    let railTop = 0;
    let centers = [0, 0, 0, 0];
    let spin = 0;
    let spinSpeed = 0;
    let lastTime = 0;
    let lastGrind = 0;

    function render(progress: number, time: number) {
      const camera1 = easeSegment(progress, 0.175, 0.25);
      const camera2 = easeSegment(progress, 0.425, 0.5);
      const camera3 = easeSegment(progress, 0.675, 0.75);
      const camera = camera1 + camera2 + camera3;

      transform(el.world, `translate(${(-camera * 800).toFixed(2)} 0)`);
      transform(el.background, `translate(${(-camera * 360).toFixed(2)} 0)`);
      glowElements.forEach((glow, index) => {
        glow.setAttribute(
          "opacity",
          clamp(1.05 - Math.abs(camera - index) * 1.25).toFixed(3),
        );
      });

      const grind = easeSegment(progress, 0.27, 0.41);
      const grinding = grind > 0.01 && grind < 0.99 ? 1 : 0;
      const pileOffset = 46 * grind;

      pileBeans.forEach((bean) => {
        bean.element.setAttribute(
          "transform",
          `translate(${bean.x.toFixed(1)} ${(
            bean.y +
            pileOffset * bean.speed
          ).toFixed(1)}) rotate(${(
            bean.rotation +
            grind * bean.direction * 28
          ).toFixed(1)}) scale(.36)`,
        );
      });

      flyData.forEach((bean, index) => {
        const fly = easeSegment(progress, bean.from, bean.to);
        const bob =
          Math.sin(time * 1.1 + index * 1.7) *
          (index === 0 ? 5 : 4) *
          (1 - fly);
        const startX = bean.startX - UX2;
        const startY = bean.startY + bob;
        const controlX = bean.endX - 60 + index * 8;
        const controlY = -30 - index * 8;
        const x =
          (1 - fly) * (1 - fly) * startX +
          2 * (1 - fly) * fly * controlX +
          fly * fly * bean.endX;
        const y =
          (1 - fly) * (1 - fly) * startY +
          2 * (1 - fly) * fly * controlY +
          fly * fly * bean.endY +
          pileOffset;
        const scale = lerp(
          bean.startScale +
            (index === 0 ? easeSegment(progress, 0, 0.16) * 0.1 : 0),
          0.36,
          easeOut(fly),
        );
        const rotation =
          bean.startRotation +
          (index === 0 ? 14 * easeSegment(progress, 0, 0.16) : 0) +
          bean.direction * 300 * fly;
        bean.use.setAttribute(
          "transform",
          `translate(${x.toFixed(2)} ${y.toFixed(
            2,
          )}) rotate(${rotation.toFixed(1)}) scale(${scale.toFixed(3)})`,
        );
        const inside = fly >= 0.995;
        if (inside !== bean.clipped) {
          bean.clipped = inside;
          if (inside) {
            bean.wrap.setAttribute("clip-path", "url(#hopClip)");
          } else {
            bean.wrap.removeAttribute("clip-path");
          }
        }
      });

      // 02 Giling
      const deltaTime = Math.min(0.05, Math.max(0, time - lastTime));
      lastTime = time;
      spinSpeed += ((grinding ? 420 : 0) - spinSpeed) * 0.08;
      spin += deltaTime * spinSpeed + (grind - lastGrind) * 540;
      lastGrind = grind;
      transform(
        el.burr,
        `translate(-122 378) rotate(${(spin % 360).toFixed(1)})`,
      );
      el.burrBlur.setAttribute(
        "opacity",
        (clamp(spinSpeed / 420) * 0.16).toFixed(3),
      );
      el.dose.textContent = `${Math.round(18 * grind)} g`;
      el.doseBar.setAttribute("width", (48 * grind).toFixed(2));
      el.dial.setAttribute(
        "transform",
        `rotate(${(grind * 300 - 60).toFixed(1)} -146 428)`,
      );
      el.led.setAttribute(
        "opacity",
        (0.5 + 0.5 * grinding * (0.55 + 0.45 * Math.sin(time * 3))).toFixed(2),
      );

      const bloom =
        easeSegment(progress, 0.56, 0.585) *
        (1 - easeSegment(progress, 0.6, 0.66));
      const mound =
        grind *
        (1 + 0.35 * bloom) *
        (1 - 0.15 * easeSegment(progress, 0.62, 0.67));
      const bedY = 324 - 13 * mound;
      el.grinderStream.setAttribute("y2", bedY.toFixed(1));
      el.grinderStream.setAttribute(
        "x1",
        (Math.sin(time * 2.2) * 0.5).toFixed(2),
      );
      el.grinderStream.setAttribute(
        "x2",
        (Math.sin(time * 2.2 + 1) * 0.8).toFixed(2),
      );
      el.grinderStream.setAttribute(
        "stroke-dashoffset",
        (-time * 40).toFixed(1),
      );
      el.grinderStream.setAttribute("opacity", (grinding * 0.8).toFixed(2));

      grounds.forEach((ground, index) => {
        const phase = (time * 2.4 + index * 0.173) % 1;
        ground.setAttribute(
          "cx",
          ((random(index) - 0.5) * 9 * (1 - phase * 0.3)).toFixed(2),
        );
        ground.setAttribute("cy", (276 + phase * (bedY - 276)).toFixed(2));
        ground.setAttribute(
          "opacity",
          (grinding * 0.9 * (1 - Math.pow(phase, 6))).toFixed(2),
        );
      });

      puffs.forEach((puff, index) => {
        const phase = (time * 1.3 + index * 0.17) % 1;
        puff.setAttribute("cx", ((index - 2.5) * 8 * phase).toFixed(2));
        puff.setAttribute("cy", (bedY - 2 - phase * 12).toFixed(2));
        puff.setAttribute("r", (1.4 + phase * 2.6).toFixed(2));
        puff.setAttribute(
          "opacity",
          (grinding * (1 - phase) * 0.45).toFixed(3),
        );
      });

      el.mound.setAttribute(
        "d",
        `M -48 -146 Q 0 ${(-146 - 26 * mound).toFixed(
          2,
        )} 48 -146 Q 0 -140 -48 -146 Z`,
      );

      aroma.forEach((item, index) => {
        const phase = (time * 0.38 + index / 3) % 1;
        transform(
          item.element,
          `translate(${(item.x + Math.sin(phase * 6.28 + index) * 4).toFixed(
            1,
          )} ${(314 - phase * 40).toFixed(1)})`,
        );
        item.element.setAttribute(
          "opacity",
          (
            grind *
            (1 - easeSegment(progress, 0.41, 0.43)) *
            Math.sin(Math.PI * phase) *
            0.5
          ).toFixed(3),
        );
      });

      // Dripper dan cangkir: satu objek yang menyambung semua adegan.
      const baseUnitX = UX2 + (UX3 - UX2) * camera2 + (UX4 - UX3) * camera3;
      const lift = easeSegment(progress, 0.8, 0.885);
      const unitScale = lerp(1, 0.82, lift);
      const unitX = baseUnitX + 46 * lift;
      const centerY =
        lerp(431, 232, lift) +
        (progress > 0.89 ? Math.sin(progress * 95) * 1.8 : 0);
      const rotation = -11 * lift;
      transform(
        el.unit,
        `translate(${unitX.toFixed(2)} ${centerY.toFixed(
          2,
        )}) rotate(${rotation.toFixed(2)}) scale(${unitScale.toFixed(
          3,
        )}) translate(0 39)`,
      );
      transform(el.unitShadow, `translate(${baseUnitX.toFixed(2)} 0)`);
      el.unitShadow.setAttribute("opacity", (0.38 * (1 - lift)).toFixed(3));

      const dripperOff = easeSegment(progress, 0.6, 0.68);
      el.dripper.setAttribute("opacity", (1 - dripperOff).toFixed(3));
      transform(
        el.dripper,
        `translate(0 ${(42 * dripperOff).toFixed(1)}) rotate(${(-4 * dripperOff).toFixed(1)} 0 -116)`,
      );

      const level =
        easeSegment(progress, 0.575, 0.675) * 0.78 -
        0.1 * easeSegment(progress, 0.9, 1);
      const coffeeHeight = 70 * Math.max(0, level);
      el.coffee.setAttribute("y", (-6 - coffeeHeight).toFixed(2));
      el.coffee.setAttribute("height", coffeeHeight.toFixed(2));
      const surfaceY = -6 - coffeeHeight;
      const surfaceWidth = 28 + 7.5 * clamp((-surfaceY - 8) / 22);
      el.surface.setAttribute("cy", surfaceY.toFixed(2));
      el.surface.setAttribute("rx", surfaceWidth.toFixed(2));
      el.surface.setAttribute("opacity", level > 0.01 ? "0.92" : "0");

      const dripAmount =
        easeSegment(progress, 0.575, 0.59) *
        (1 - easeSegment(progress, 0.7, 0.72));
      el.drip.setAttribute("d", `M 0 -84 L 0 ${(surfaceY - 2).toFixed(1)}`);
      el.drip.setAttribute("opacity", dripAmount.toFixed(2));
      el.drip.setAttribute("stroke-dashoffset", (-time * 26).toFixed(1));

      const steamOpacity = easeSegment(progress, 0.79, 0.85);
      steamMug.forEach((steam, index) => {
        const phase = (time * 0.32 + index / 3) % 1;
        transform(
          steam.element,
          `translate(${(steam.x + Math.sin(phase * 6.28 + index) * 4).toFixed(
            1,
          )} ${(-82 - phase * 34).toFixed(1)})`,
        );
        steam.element.setAttribute(
          "opacity",
          (steamOpacity * Math.sin(Math.PI * phase) * 0.5).toFixed(3),
        );
      });

      // 03 Seduh
      const liftK =
        easeSegment(progress, 0.505, 0.55) *
        (1 - easeSegment(progress, 0.665, 0.7));
      const tilt =
        easeSegment(progress, 0.525, 0.56) *
        (1 - easeSegment(progress, 0.66, 0.69));
      const pour =
        easeSegment(progress, 0.552, 0.572) *
        (1 - easeSegment(progress, 0.655, 0.672));
      let handX = lerp(250, 170, liftK);
      let handY = lerp(345, 230, liftK);
      handX += Math.sin(progress * 260) * 8 * pour;
      handY += Math.cos(progress * 260) * 3 * pour;
      const kettleAngle = -18 * tilt;
      const baristaArm = inverseKinematics(300, 240, handX, handY, 95, 92, -1);
      const midX =
        baristaArm.elbowX + (baristaArm.handX - baristaArm.elbowX) * 0.3;
      const midY =
        baristaArm.elbowY + (baristaArm.handY - baristaArm.elbowY) * 0.3;
      el.baristaSleeve.setAttribute(
        "points",
        points(300, 240, baristaArm.elbowX, baristaArm.elbowY, midX, midY),
      );
      el.baristaForearm.setAttribute(
        "points",
        points(midX, midY, baristaArm.handX, baristaArm.handY),
      );
      transform(
        el.kettle,
        `translate(${baristaArm.handX.toFixed(
          1,
        )} ${baristaArm.handY.toFixed(1)}) rotate(${kettleAngle.toFixed(2)})`,
      );
      el.baristaHand.setAttribute("cx", baristaArm.handX.toFixed(1));
      el.baristaHand.setAttribute("cy", baristaArm.handY.toFixed(1));
      const kettleRadians = (kettleAngle * Math.PI) / 180;
      const tipX =
        baristaArm.handX +
        -172 * Math.cos(kettleRadians) -
        -22 * Math.sin(kettleRadians);
      const tipY =
        baristaArm.handY +
        -172 * Math.sin(kettleRadians) +
        -22 * Math.cos(kettleRadians);
      const streamPath = `M ${tipX.toFixed(1)} ${tipY.toFixed(
        1,
      )} C ${(tipX - 5).toFixed(1)} ${(tipY + 24).toFixed(
        1,
      )}, ${(tipX - 2).toFixed(1)} ${(bedY - 22).toFixed(
        1,
      )}, ${tipX.toFixed(1)} ${bedY.toFixed(1)}`;
      el.pourStream.setAttribute("d", streamPath);
      el.pourHalo.setAttribute("d", streamPath);
      el.pourStream.setAttribute("opacity", (pour * 0.95).toFixed(2));
      el.pourHalo.setAttribute("opacity", (pour * 0.22).toFixed(2));
      el.pourStream.setAttribute("stroke-dasharray", "14 5");
      el.pourStream.setAttribute("stroke-dashoffset", (-time * 70).toFixed(1));
      const coneOpacity =
        easeSegment(progress, 0.56, 0.6) *
        (1 - easeSegment(progress, 0.7, 0.74));
      steamCone.forEach((steam, index) => {
        const phase = (time * 0.4 + index / 3) % 1;
        transform(
          steam.element,
          `translate(${(steam.x + Math.sin(phase * 6.28 + index) * 4).toFixed(
            1,
          )} ${(312 - phase * 40).toFixed(1)})`,
        );
        steam.element.setAttribute(
          "opacity",
          (coneOpacity * Math.sin(Math.PI * phase) * 0.42).toFixed(3),
        );
      });

      // 04 Nikmati
      const sip = easeSegment(progress, 0.84, 0.88);
      const mugRadians = (rotation * Math.PI) / 180;
      const handleX = 52 * unitScale;
      const handleY = -6 * unitScale;
      const targetHandX =
        unitX -
        UX4 +
        handleX * Math.cos(mugRadians) -
        handleY * Math.sin(mugRadians);
      const targetHandY =
        centerY +
        handleX * Math.sin(mugRadians) +
        handleY * Math.cos(mugRadians);
      const arrive = easeSegment(progress, 0.74, 0.775);
      const customerArm = inverseKinematics(
        120,
        250,
        lerp(72, targetHandX, arrive),
        lerp(440, targetHandY, arrive),
        105,
        100,
        -1,
      );
      const customerMidX =
        customerArm.elbowX + (customerArm.handX - customerArm.elbowX) * 0.8;
      const customerMidY =
        customerArm.elbowY + (customerArm.handY - customerArm.elbowY) * 0.8;
      el.customerSleeve.setAttribute(
        "points",
        points(
          120,
          250,
          customerArm.elbowX,
          customerArm.elbowY,
          customerMidX,
          customerMidY,
        ),
      );
      el.customerHand.setAttribute("cx", customerArm.handX.toFixed(1));
      el.customerHand.setAttribute("cy", customerArm.handY.toFixed(1));
      transform(el.head, `rotate(${(-5 * lift).toFixed(2)} 110 220)`);
      el.eyeOpen.setAttribute("opacity", (1 - sip).toFixed(2));
      el.eyeShut.setAttribute("opacity", sip.toFixed(2));
      el.blush.setAttribute(
        "opacity",
        (easeSegment(progress, 0.85, 0.93) * 0.55).toFixed(2),
      );
      el.smile.setAttribute("opacity", (1 - lift).toFixed(2));
      el.sparks.setAttribute(
        "opacity",
        (
          easeSegment(progress, 0.88, 0.94) *
          (0.55 + 0.45 * Math.sin(time * 2.6))
        ).toFixed(2),
      );
      el.sparks.setAttribute(
        "transform",
        `translate(0 ${(Math.sin(time * 1.4) * 2).toFixed(2)})`,
      );

      motes.forEach((mote) => {
        const x = ((((mote.x - camera * 800 * 1.2) % 900) + 900) % 900) - 50;
        const y = ((((mote.y - time * mote.speed) % 700) + 700) % 700) - 50;
        mote.element.setAttribute("cx", x.toFixed(1));
        mote.element.setAttribute("cy", y.toFixed(1));
        mote.element.setAttribute(
          "opacity",
          (0.14 + 0.24 * Math.abs(Math.sin(time * 0.6 + mote.phase))).toFixed(
            2,
          ),
        );
      });

      // UI di luar SVG
      const index = clamp(Math.round(camera), 0, 3);
      if (index !== currentIndex) {
        currentIndex = index;
        stepButtons.forEach((button, buttonIndex) => {
          button.dataset.active = String(buttonIndex === index);
          if (buttonIndex === index) {
            button.setAttribute("aria-current", "step");
          } else {
            button.removeAttribute("aria-current");
          }
        });
        count.textContent = `0${index + 1} / 04`;
        label.textContent = NAMES[index];
      }
      const whole = Math.floor(clamp(camera, 0, 2.9999));
      const fraction = clamp(camera - whole);
      const dotY = lerp(
        centers[whole],
        centers[whole + 1] ?? centers[whole],
        fraction,
      );
      dot.style.transform = `translateY(${(dotY - 3.5).toFixed(1)}px)`;
      railFill.style.height = `${Math.max(0, dotY - railTop).toFixed(1)}px`;
      barElements.forEach((bar, barIndex) => {
        bar.style.setProperty("--f", clamp(progress * 4 - barIndex).toFixed(3));
      });
    }

    // ---------- Posisi garis dan titik daftar ----------
    function layout() {
      const base = steps.getBoundingClientRect().top;
      centers = stepButtons.map((button) => {
        const name = button.querySelector<HTMLElement>("[data-step-name]");
        if (!name) return 0;
        const rect = name.getBoundingClientRect();
        return rect.top - base + rect.height / 2;
      });
      railTop = centers[0];
      rail.style.top = `${centers[0]}px`;
      rail.style.height = `${centers[3] - centers[0]}px`;
      railFill.style.top = "0px";
    }

    // ---------- Scroll dan loop ----------
    const reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduce = reduceQuery.matches;
    let target = 0;
    let current = 0;
    let visible = true;
    let frame = 0;
    let disposed = false;
    const start = performance.now();
    const total = () => Math.max(1, section.offsetHeight - window.innerHeight);

    const readScroll = () => {
      const rect = section.getBoundingClientRect();
      target = clamp(-rect.top / total());
      visible = rect.bottom > -200 && rect.top < window.innerHeight + 200;
    };

    const stepTo = (index: number) => {
      const top =
        section.getBoundingClientRect().top +
        window.scrollY +
        STOPS[index] * total();
      window.scrollTo({
        top,
        behavior: reduce ? "auto" : "smooth",
      });
    };
    const onStepClick = (event: MouseEvent) => {
      const button = event.currentTarget as HTMLButtonElement;
      stepTo(Number(button.dataset.i));
    };
    stepButtons.forEach((button) => {
      button.addEventListener("click", onStepClick);
    });

    const onResize = () => {
      readScroll();
      layout();
      render(current, reduce ? 0 : (performance.now() - start) / 1000);
    };
    const onReduceChange = (event: MediaQueryListEvent) => {
      reduce = event.matches;
      if (reduce) {
        current = STOPS[reduceStepIndex(target)];
        render(current, 0);
      }
    };

    const frameLoop = (now: number) => {
      if (disposed) return;
      const time = reduce ? 0 : (now - start) / 1000;
      if (reduce) {
        current = STOPS[reduceStepIndex(target)];
      } else {
        current += (target - current) * 0.14;
        if (Math.abs(target - current) < 1e-4) current = target;
      }
      if (visible) render(current, time);
      frame = requestAnimationFrame(frameLoop);
    };

    const resizeObserver = new ResizeObserver(() => {
      layout();
      render(current, reduce ? 0 : (performance.now() - start) / 1000);
    });
    resizeObserver.observe(steps);

    const mediaQuery = window.matchMedia("(max-width: 820px)");
    const onMediaChange = () => placeStage();
    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener("change", onMediaChange);
    } else {
      mediaQuery.addListener(onMediaChange);
    }

    window.addEventListener("scroll", readScroll, { passive: true });
    window.addEventListener("resize", onResize);
    if (reduceQuery.addEventListener) {
      reduceQuery.addEventListener("change", onReduceChange);
    } else {
      reduceQuery.addListener(onReduceChange);
    }

    placeStage();
    layout();
    readScroll();
    current = reduce ? STOPS[reduceStepIndex(target)] : target;
    render(current, 0);
    if (document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (disposed) return;
        layout();
        render(current, 0);
      });
    }
    frame = requestAnimationFrame(frameLoop);

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      window.removeEventListener("scroll", readScroll);
      window.removeEventListener("resize", onResize);
      if (reduceQuery.removeEventListener) {
        reduceQuery.removeEventListener("change", onReduceChange);
      } else {
        reduceQuery.removeListener(onReduceChange);
      }
      if (mediaQuery.removeEventListener) {
        mediaQuery.removeEventListener("change", onMediaChange);
      } else {
        mediaQuery.removeListener(onMediaChange);
      }
      stepButtons.forEach((button) => {
        button.removeEventListener("click", onStepClick);
      });
      host.innerHTML = ritualSvg;
    };
  }, []);

  return (
    <section
      ref={root}
      id="proses"
      className={s.ritual}
      data-nav-surface="coffee"
      aria-labelledby="proses-title"
    >
      <div className={s.pin}>
        <div className={s.wrap}>
          <div className={s.grid}>
            <div className={s.copy}>
              <div className={s.head}>
                <p className={s.eyebrow}>Dari biji kopi ke cangkir</p>
                <h2 id="proses-title" className={s.title}>
                  Hal kecil.
                  <span className={s.serif}>Bagian dari setiap seduhan</span>
                </h2>
              </div>
              <div className={s.stageSlot} data-ritual="stageSlot" />
              <ol className={s.steps} data-ritual="steps">
                <div className={s.rail} data-ritual="rail" aria-hidden="true">
                  <i data-ritual="railFill" />
                </div>
                <span className={s.dot} data-ritual="dot" aria-hidden="true" />
                {STEPS.map(([title, description], index) => (
                  <li key={title}>
                    <button
                      className={s.step}
                      type="button"
                      data-step
                      data-i={index}
                      data-active={index === 0}
                      aria-current={index === 0 ? "step" : undefined}
                    >
                      <span className={s.num}>
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <span className={s.name} data-step-name>
                        {title}
                      </span>
                      <span className={s.desc}>{description}</span>
                    </button>
                  </li>
                ))}
              </ol>
            </div>

            <div className={s.stageWrap} data-ritual="stageWrap">
              <div className={s.stage} data-ritual="stage">
                <div
                  ref={svgHost}
                  className={s.svgHost}
                  dangerouslySetInnerHTML={{ __html: ritualSvg }}
                />
                <div className={s.foot} aria-hidden="true">
                  <div>
                    <span className={s.count} data-ritual="cnt">
                      01 / 04
                    </span>
                    <b className={s.label} data-ritual="lab">
                      Biji
                    </b>
                  </div>
                  <div className={s.bars} data-ritual="bars">
                    <span />
                    <span />
                    <span />
                    <span />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

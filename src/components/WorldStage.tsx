"use client";

import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from "motion/react";
import type { ReactNode, PointerEvent } from "react";

export function WorldStage({
  backdrop,
  children,
}: {
  backdrop: ReactNode;
  children: ReactNode;
}) {
  const reduce = useReducedMotion();
  const targetX = useMotionValue(0);
  const targetY = useMotionValue(0);
  const x = useSpring(targetX, { stiffness: 35, damping: 22 });
  const y = useSpring(targetY, { stiffness: 35, damping: 22 });
  const move = (event: PointerEvent<HTMLElement>) => {
    if (reduce || event.pointerType !== "mouse") return;
    const bounds = event.currentTarget.getBoundingClientRect();
    targetX.set((event.clientX - bounds.left - bounds.width / 2) * -0.014);
    targetY.set((event.clientY - bounds.top - bounds.height / 2) * -0.01);
  };
  return (
    <section
      className="world-hero"
      aria-labelledby="hero-title"
      onPointerMove={move}
      onPointerLeave={() => {
        targetX.set(0);
        targetY.set(0);
      }}
    >
      <motion.div
        className="world-backdrop"
        style={{ x: reduce ? 0 : x, y: reduce ? 0 : y }}
        aria-hidden="true"
      >
        {backdrop}
      </motion.div>
      {children}
    </section>
  );
}

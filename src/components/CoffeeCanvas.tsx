"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { Group, Vector2, MathUtils } from "three";

function Cup({ angle, active }: { angle: number; active: boolean }) {
  const group = useRef<Group>(null);
  const { invalidate } = useThree();
  const profile = useMemo(
    () => [
      new Vector2(0.42, -0.65),
      new Vector2(0.48, -0.59),
      new Vector2(0.65, -0.3),
      new Vector2(0.81, 0.2),
      new Vector2(0.88, 0.59),
      new Vector2(0.86, 0.66),
      new Vector2(0.81, 0.66),
      new Vector2(0.78, 0.55),
      new Vector2(0.64, -0.15),
      new Vector2(0.43, -0.47),
      new Vector2(0, -0.47),
    ],
    [],
  );
  useEffect(() => {
    if (active) invalidate();
  }, [angle, active, invalidate]);
  useFrame((_, delta) => {
    if (!active || !group.current) return;
    group.current.rotation.y = MathUtils.damp(
      group.current.rotation.y,
      angle,
      6,
      delta,
    );
    if (Math.abs(group.current.rotation.y - angle) > 0.001) invalidate();
  });
  return (
    <group ref={group} rotation={[0.08, 0, -0.08]}>
      <mesh>
        <latheGeometry args={[profile, 64]} />
        <meshStandardMaterial
          color="#efe5cd"
          roughness={0.28}
          metalness={0.06}
        />
      </mesh>
      <mesh
        position={[0.86, 0.03, 0]}
        rotation={[0, 0, 0.12]}
        scale={[0.72, 1, 1]}
      >
        <torusGeometry args={[0.43, 0.09, 16, 48]} />
        <meshStandardMaterial color="#eee3c9" roughness={0.25} />
      </mesh>
      <mesh position={[0, 0.5, 0]}>
        <cylinderGeometry args={[0.775, 0.775, 0.025, 64]} />
        <meshStandardMaterial color="#4a2414" roughness={0.22} />
      </mesh>
      <mesh position={[0, -0.72, 0]}>
        <cylinderGeometry args={[1.22, 1.12, 0.1, 64]} />
        <meshStandardMaterial
          color="#d6bb8f"
          roughness={0.32}
          metalness={0.2}
        />
      </mesh>
      <mesh position={[0, 0.523, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.71, 0.016, 8, 64]} />
        <meshStandardMaterial color="#c89354" roughness={0.5} />
      </mesh>
    </group>
  );
}
export default function CoffeeCanvas({
  angle,
  active,
  onError,
}: {
  angle: number;
  active: boolean;
  onError: () => void;
}) {
  const cleanup = useRef<(() => void) | null>(null);
  useEffect(() => () => cleanup.current?.(), []);
  return (
    <Canvas
      frameloop="demand"
      camera={{ position: [0, 1.8, 4.8], fov: 37 }}
      dpr={[1, 1.5]}
      gl={{ antialias: true, alpha: true }}
      onCreated={({ gl }) => {
        const canvas = gl.domElement;
        const lost = (event: Event) => {
          event.preventDefault();
          onError();
        };
        canvas.addEventListener("webglcontextlost", lost);
        cleanup.current = () =>
          canvas.removeEventListener("webglcontextlost", lost);
      }}
    >
      <ambientLight intensity={1.7} />
      <directionalLight position={[3, 5, 4]} color="#ffe1b0" intensity={4} />
      <directionalLight position={[-4, 1, 2]} color="#9fd3cb" intensity={2} />
      <directionalLight position={[0, 4, -3]} color="#f1c282" intensity={3} />
      <Cup angle={angle} active={active} />
    </Canvas>
  );
}

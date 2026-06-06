"use client";

/**
 * components/wrapup/CelebrationScene.tsx
 *
 * The WebGL (react-three-fiber) part of the completion celebration. This is the
 * ONLY file that imports three / R3F / drei, so it is lazy-loaded by
 * CompletionCelebration via next/dynamic({ ssr:false }) — three.js is split into
 * its own chunk and only fetched when the celebration actually plays.
 *
 * A gold UOG-style medal (built entirely from primitives — no 3D asset, no HDR,
 * no font CDN) is driven by a `stage` prop (1→2→3). Each frame the medal lerps
 * toward per-stage targets (depth, scale, spin) so motion is smooth and
 * frame-rate-independent. Studio reflections come from in-memory <Lightformer>
 * panels, so nothing is downloaded at runtime.
 */

import { useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Float, Environment, Lightformer, Sparkles, ContactShadows } from "@react-three/drei";
import { Group, MathUtils } from "three";

const GOLD = "#c9a13f";
const GOLD_DEEP = "#8a6a1d";
const NAVY = "#16264c";

function Medal({ stage }: { stage: number }) {
  const group = useRef<Group>(null);

  useFrame((_, delta) => {
    const g = group.current;
    if (!g) return;

    // Per-stage targets: arrive (1) → pulse (2) → shrink & settle (3).
    const targetScale = stage === 3 ? 0.5 : stage === 2 ? 1.05 : 1;
    const targetY = stage === 3 ? 0.5 : 0;

    g.position.z = MathUtils.damp(g.position.z, 0, 4, delta);
    g.position.y = MathUtils.damp(g.position.y, targetY, 4, delta);
    const s = MathUtils.damp(g.scale.x, targetScale, 5, delta);
    g.scale.setScalar(s);

    if (stage === 3) {
      // Settle facing the camera (snap to the nearest full turn).
      const nearest = Math.round(g.rotation.y / (Math.PI * 2)) * (Math.PI * 2);
      g.rotation.y = MathUtils.damp(g.rotation.y, nearest, 5, delta);
    } else {
      g.rotation.y += (stage === 2 ? 7 : 0.7) * delta;
    }
  });

  return (
    <group ref={group} position={[0, 0, -8]} scale={0.2}>
      {/* Ribbon tails (navy) behind the disc */}
      <mesh position={[-0.34, -1.45, -0.06]} rotation={[0, 0, 0.16]}>
        <boxGeometry args={[0.42, 1.5, 0.06]} />
        <meshStandardMaterial color={NAVY} metalness={0.2} roughness={0.6} />
      </mesh>
      <mesh position={[0.34, -1.45, -0.06]} rotation={[0, 0, -0.16]}>
        <boxGeometry args={[0.42, 1.5, 0.06]} />
        <meshStandardMaterial color={NAVY} metalness={0.2} roughness={0.6} />
      </mesh>

      {/* Gold disc (coin facing the camera) */}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[1.15, 1.15, 0.18, 64]} />
        <meshStandardMaterial color={GOLD} metalness={1} roughness={0.22} />
      </mesh>

      {/* Outer rim */}
      <mesh>
        <torusGeometry args={[1.15, 0.085, 24, 96]} />
        <meshStandardMaterial color={GOLD_DEEP} metalness={1} roughness={0.3} />
      </mesh>

      {/* Inset navy face */}
      <mesh position={[0, 0, 0.1]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.86, 0.86, 0.04, 64]} />
        <meshStandardMaterial color={NAVY} metalness={0.5} roughness={0.45} />
      </mesh>

      {/* Inner gold ring detail */}
      <mesh position={[0, 0, 0.13]}>
        <torusGeometry args={[0.7, 0.04, 20, 80]} />
        <meshStandardMaterial color={GOLD} metalness={1} roughness={0.25} />
      </mesh>

      {/* A small embossed gold star at the centre */}
      <mesh position={[0, 0, 0.16]} rotation={[0, 0, Math.PI / 10]}>
        <cylinderGeometry args={[0.34, 0.34, 0.05, 5]} />
        <meshStandardMaterial color={GOLD} metalness={1} roughness={0.2} />
      </mesh>
    </group>
  );
}

export default function CelebrationScene({ stage }: { stage: number }) {
  return (
    <Canvas
      camera={{ position: [0, 0, 6], fov: 42 }}
      dpr={[1, 2]}
      gl={{ antialias: true, powerPreference: "high-performance", alpha: true }}
      style={{ position: "absolute", inset: 0 }}
    >
      <ambientLight intensity={0.55} />
      <directionalLight position={[4, 6, 6]} intensity={2.2} />
      <directionalLight position={[-5, 2, 3]} intensity={0.8} color="#fff2cf" />

      <Float speed={2} rotationIntensity={0.35} floatIntensity={0.7}>
        <Medal stage={stage} />
      </Float>

      <Sparkles count={70} scale={9} size={4} speed={0.4} opacity={0.7} color="#e7c66a" />

      <ContactShadows position={[0, -1.9, 0]} opacity={0.4} scale={12} blur={2.6} far={4.5} />

      {/* In-memory studio reflections — no HDR/CDN download */}
      <Environment resolution={64}>
        <Lightformer form="rect" intensity={2.2} position={[3, 3, 4]} scale={6} color="#fff4d6" />
        <Lightformer form="rect" intensity={1.2} position={[-4, 1, 2]} scale={6} color="#ffffff" />
        <Lightformer form="ring" intensity={1.6} position={[0, -2, 3]} scale={4} color="#c9a13f" />
      </Environment>
    </Canvas>
  );
}

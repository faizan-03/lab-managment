"use client";

/**
 * components/wrapup/CompletionCelebration.tsx
 *
 * Full-screen, play-once celebration overlay that gates the certificate unlock.
 * Runs a 3-stage sequence (Medal → Burst → Reveal) and calls onDone when it
 * finishes. The heavy WebGL scene is lazy-loaded (next/dynamic, ssr:false) so
 * three.js only ships when the celebration actually plays.
 *
 * This shell imports NO three/R3F itself — it owns the timeline, the confetti
 * burst, the headline, and the Skip button.
 */

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { motion, AnimatePresence } from "framer-motion";
import { X } from "lucide-react";

const CelebrationScene = dynamic(() => import("./CelebrationScene"), { ssr: false, loading: () => null });
const Confetti = dynamic(() => import("react-confetti"), { ssr: false });

export interface CompletionCelebrationProps {
  name?: string;
  grade?: string | null;
  onDone: () => void;
  onSkip: () => void;
}

export function CompletionCelebration({ name, grade, onDone, onSkip }: CompletionCelebrationProps) {
  const [stage, setStage] = useState(1);
  const [dims, setDims] = useState({ w: 0, h: 0 });
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    const t = timers.current;
    // Defer the dims set so it isn't a synchronous setState-in-effect.
    const raf = requestAnimationFrame(() =>
      setDims({ w: window.innerWidth, h: window.innerHeight }),
    );
    t.push(setTimeout(() => setStage(2), 1600)); // burst
    t.push(setTimeout(() => setStage(3), 3300)); // reveal
    t.push(setTimeout(() => onDone(), 5200)); // hand-off → unlock
    return () => {
      cancelAnimationFrame(raf);
      t.forEach(clearTimeout);
    };
    // Run the timeline once on mount; onDone is provided stably by the parent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const firstName = name ? name.trim().split(/\s+/)[0] : "";

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.4 }}
      className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Completion celebration"
    >
      {/* 3D scene fills the overlay; the medal is camera-centred */}
      <div className="absolute inset-0">
        <CelebrationScene stage={stage} />
      </div>

      {/* Confetti burst from stage 2 */}
      {stage >= 2 && dims.w > 0 && (
        <Confetti
          width={dims.w}
          height={dims.h}
          recycle={false}
          numberOfPieces={520}
          gravity={0.2}
          tweenDuration={6000}
          colors={["#c9a13f", "#e7c66a", "#16264c", "#8a1c3b", "#ffffff"]}
          style={{ position: "fixed", inset: 0, zIndex: 10, pointerEvents: "none" }}
        />
      )}

      {/* Headline appears with the burst */}
      <AnimatePresence>
        {stage >= 2 && (
          <motion.div
            key="headline"
            initial={{ opacity: 0, y: 28, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: "spring", stiffness: 180, damping: 16 }}
            className="pointer-events-none absolute inset-x-0 bottom-[15%] z-20 px-6 text-center"
          >
            <h2 className="text-3xl font-extrabold text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.55)] sm:text-4xl">
              You did it{firstName ? `, ${firstName}` : ""}! 🎉
            </h2>
            <p className="mt-2 text-sm text-amber-200/90">
              {grade ? `Final grade: ${grade} — ` : ""}You&apos;ve completed the lab.
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Skip */}
      <button
        onClick={onSkip}
        className="absolute right-5 top-5 z-30 flex items-center gap-1 rounded-full border border-white/30 bg-white/10 px-3 py-1.5 text-xs font-medium text-white/90 backdrop-blur transition-colors hover:bg-white/20"
      >
        Skip <X size={13} />
      </button>
    </motion.div>
  );
}

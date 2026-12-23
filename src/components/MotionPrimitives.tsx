import { useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';

/** CEMIAR's signature quartic ease-out curve (mirrors Lenis + GSAP easing). */
export const CEMIAR_EASE = [0.22, 1, 0.36, 1] as const;

export const REVEAL_VIEWPORT = {
  once: true,
  amount: 0.16,
} as const;

interface RevealBlockProps {
  children: ReactNode;
  delay?: number;
  className?: string;
  yOffset?: number;
}

/**
 * Mirrors CEMIAR's scroll-reveal signature: translate3d(0, 30%, 0) -> 0
 * paired with crisp opacity fade and smooth quartic deceleration.
 */
export function RevealBlock({
  children,
  delay = 0,
  className = '',
  yOffset = 32,
}: RevealBlockProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: yOffset }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={REVEAL_VIEWPORT}
      transition={{ duration: 0.82, delay, ease: CEMIAR_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface InteractiveModuleCardProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  tone: 'violet-solid' | 'light' | 'frosted-dark';
}

/**
 * Architectural module card with CEMIAR-calibrated scroll entrance,
 * micro-lift on hover, and subtle pointer-tracking optical sheen.
 */
export function InteractiveModuleCard({
  children,
  className = '',
  delay = 0,
  tone,
}: InteractiveModuleCardProps) {
  const [spotlight, setSpotlight] = useState<{ x: number; y: number; active: boolean }>({
    x: 50,
    y: 50,
    active: false,
  });

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setSpotlight({
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100,
      active: true,
    });
  };

  const handlePointerLeave = () => {
    setSpotlight((prev) => ({ ...prev, active: false }));
  };

  const sheenColor =
    tone === 'light'
      ? 'rgba(87, 69, 230, 0.08)'
      : tone === 'frosted-dark'
      ? 'rgba(145, 136, 255, 0.13)'
      : 'rgba(255, 255, 255, 0.16)';

  return (
    <motion.article
      initial={{ opacity: 0, y: 34 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={REVEAL_VIEWPORT}
      transition={{ duration: 0.78, delay, ease: CEMIAR_EASE }}
      whileHover={{ y: -6, transition: { type: 'spring', stiffness: 260, damping: 24 } }}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`group relative overflow-hidden ${className}`}
    >
      {/* Pointer-tracking optical glass highlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: spotlight.active ? 1 : 0,
          background: `radial-gradient(360px circle at ${spotlight.x}% ${spotlight.y}%, ${sheenColor}, transparent 68%)`,
        }}
      />
      <div className="relative z-10 flex h-full flex-col justify-between">
        {children}
      </div>
    </motion.article>
  );
}

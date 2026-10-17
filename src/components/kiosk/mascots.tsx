"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";

/**
 * Kiosk Mascots — lightweight, dependency-free SVG characters animated with CSS.
 *
 * All animation is pure CSS keyframes + transforms/opacity (60fps friendly).
 * Respects prefers-reduced-motion via globals.css (animation-duration: 0.01ms).
 * No external image assets — everything is drawn inline with SVG.
 */

/* ------------------------------------------------------------
   1. Chef mascot — waves on the welcome screen
   ------------------------------------------------------------ */
export function ChefMascot({ className }: { className?: string }) {
  return (
    <div className={cn("relative inline-block", className)}>
      {/* Shadow */}
      <ellipse
        cx="90"
        cy="126"
        rx="56"
        ry="10"
        fill="#000"
        opacity={0.12}
        className="animate-none"
      />
      {/* Body / torso */}
      <path
        d="M70 100 Q60 100 55 85 Q50 70 70 70 Q90 70 95 85 Q100 100 90 100 Z"
        fill="#fbcfe8"
        stroke="#e879f9"
        strokeWidth="2"
      />
      {/* Chef coat */}
      <path
        d="M55 85 Q50 75 50 65 Q55 55 75 55 Q95 55 100 65 Q100 75 95 85 Q90 85 75 85 Z"
        fill="#ffffff"
        stroke="#cbd5e1"
        strokeWidth="1.5"
      />
      {/* Arms */}
      <path
        d="M50 75 Q40 75 35 85 Q30 95 45 90"
        fill="none"
        stroke="#fbcfe8"
        strokeWidth="6"
        strokeLinecap="round"
        className="chef-left-arm"
      />
      <path
        d="M100 75 Q110 75 115 85 Q120 95 105 90"
        fill="none"
        stroke="#fbcfe8"
        strokeWidth="6"
        strokeLinecap="round"
      />
      {/* Hands */}
      <circle cx="30" cy="95" r="4" fill="#fcd34d" />
      <circle cx="120" cy="95" r="4" fill="#fcd34d" />
      {/* Chef hat */}
      <path
        d="M45 55 Q40 45 40 35 Q50 25 75 20 Q100 25 110 35 Q110 45 105 55 Z"
        fill="#ffffff"
        stroke="#cbd5e1"
        strokeWidth="2"
      />
      <path d="M45 50 Q75 45 105 50" fill="none" stroke="#cbd5e1" strokeWidth="2" />
      {/* Face */}
      <circle cx="70" cy="70" r="14" fill="#fcd34d" stroke="#d97706" strokeWidth="1.5" />
      {/* Eyes */}
      <circle cx="64" cy="66" r="2" fill="#111827" />
      <circle cx="76" cy="66" r="2" fill="#111827" />
      {/* Smile */}
      <path d="M66 74 Q70 78 74 74" fill="none" stroke="#111827" strokeWidth="2" strokeLinecap="round" />
      {/* Hat pom-pom */}
      <circle cx="75" cy="20" r="5" fill="#d97706" />
    </div>
  );
}

/* ------------------------------------------------------------
   2. Food Truck mascot — the truck with eyes & smile
   ------------------------------------------------------------ */
export function TruckMascot({ className }: { className?: string }) {
  return (
    <div className={cn("relative inline-block", className)}>
      <svg
        width="160"
        height="120"
        viewBox="0 0 160 120"
        className="block drop-shadow-lg"
        aria-hidden
      >
        <defs>
          <filter id="truckShadow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="4" stdDeviation="6" flood-opacity="0.15" />
          </filter>
        </defs>

        {/* Wheels */}
        <circle cx="38" cy="92" r="12" fill="#1f2937" />
        <circle cx="38" cy="92" r="5" fill="#9ca3af" />
        <circle cx="122" cy="92" r="12" fill="#1f2937" />
        <circle cx="122" cy="92" r="5" fill="#9ca3af" />

        {/* Truck body */}
        <path
          d="M20 40 Q20 25 35 25 Q55 25 70 35 Q90 35 105 25 Q125 25 130 35 Q140 35 140 45 L140 90 Q140 98 132 98 L28 98 Q20 98 20 90 Z"
          fill="#14382a"
          stroke="#0d261d"
          strokeWidth="2"
          filter="url(#truckShadow)"
        />
        {/* Roof stripe */}
        <path
          d="M35 25 Q70 20 105 25"
          fill="none"
          stroke="#fcd34d"
          strokeWidth="4"
          strokeLinecap="round"
        />
        {/* Window */}
        <rect x="50" y="48" width="50" height="30" rx="4" fill="#e0f2fe" stroke="#0ea5e9" strokeWidth="2" />
        {/* Window cross */}
        <line x1="75" y1="48" x2="75" y2="78" stroke="#0ea5e9" strokeWidth="2" />
        <line x1="50" y1="63" x2="100" y2="63" stroke="#0ea5e9" strokeWidth="2" />
        {/* Serving hatch */}
        <path d="M75 78 Q75 85 85 85 Q95 85 95 78 Z" fill="#f1f5f9" stroke="#cbd5e1" strokeWidth="1" />

        {/* Face on front of truck */}
        <circle cx="95" cy="62" r="10" fill="#fbcfe8" stroke="#e879f9" strokeWidth="2" />
        <circle cx="92" cy="59" r="2" fill="#111827" />
        <circle cx="98" cy="59" r="2" fill="#111827" />
        <path d="M92 65 Q95 68 98 65" fill="none" stroke="#111827" strokeWidth="2" strokeLinecap="round" />

        {/* Steam / aroma lines */}
        <path d="M55 50 Q60 40 65 45" fill="none" stroke="#cbd5e1" strokeWidth="2" strokeLinecap="round" opacity="0.6" />
        <path d="M70 48 Q75 38 80 43" fill="none" stroke="#cbd5e1" strokeWidth="2" strokeLinecap="round" opacity="0.6" />
      </svg>
    </div>
  );
}

/* ------------------------------------------------------------
   3. Fresh ingredient mascots — small animated food items
   ------------------------------------------------------------ */
interface IngredientMascotProps {
  type: "tomato" | "broccoli" | "cheese" | "bun";
  size?: "sm" | "md" | "lg";
  className?: string;
  style?: React.CSSProperties;
}

export function IngredientMascot({
  type,
  size = "md",
  className,
  style,
}: IngredientMascotProps) {
  const sizeMap = { sm: "size-8", md: "size-12", lg: "size-16" };
  return (
    <div className={cn("inline-block relative", sizeMap[size], className)} style={style}>
      {type === "tomato" && (
        <svg width="48" height="48" viewBox="0 0 48 48" aria-hidden>
          <circle cx="24" cy="30" r="14" fill="#ef4444" />
          <ellipse cx="24" cy="22" rx="10" ry="6" fill="#dc2626" />
          <path d="M24 20 Q20 16 24 12 Q28 16 24 20" fill="#16a34a" />
          <circle cx="18" cy="26" r="2" fill="#ffffff" opacity="0.6" />
          <circle cx="30" cy="24" r="2" fill="#ffffff" opacity="0.6" />
        </svg>
      )}
      {type === "broccoli" && (
        <svg width="48" height="48" viewBox="0 0 48 48" aria-hidden>
          <rect x="20" y="28" width="8" height="16" rx="2" fill="#65a30d" />
          <path d="M14 28 Q24 14 34 28" fill="#16a34a" stroke="#15803d" strokeWidth="2" />
          <path d="M16 26 Q24 18 32 26" fill="none" stroke="#15803d" strokeWidth="2" />
          <circle cx="20" cy="22" r="1.5" fill="#ffffff" opacity="0.7" />
          <circle cx="28" cy="20" r="1.5" fill="#ffffff" opacity="0.7" />
        </svg>
      )}
      {type === "cheese" && (
        <svg width="48" height="48" viewBox="0 0 48 48" aria-hidden>
          <path d="M12 12 L36 12 L36 36 L12 36 Z" fill="#fcd34d" stroke="#d97706" strokeWidth="2" />
          <circle cx="18" cy="18" r="2" fill="#d97706" opacity="0.6" />
          <circle cx="28" cy="22" r="2" fill="#d97706" opacity="0.6" />
          <circle cx="22" cy="28" r="2" fill="#d97706" opacity="0.6" />
          <circle cx="32" cy="30" r="2" fill="#d97706" opacity="0.6" />
          <path d="M12 12 L16 8 L36 8 L36 12 Z" fill="#eab308" />
        </svg>
      )}
      {type === "bun" && (
        <svg width="48" height="48" viewBox="0 0 48 48" aria-hidden>
          <path d="M12 28 Q12 18 24 18 Q36 18 36 28 Q36 38 24 38 Q12 38 12 28 Z" fill="#fcd34d" stroke="#d97706" strokeWidth="2" />
          <path d="M12 23 Q24 20 36 23" fill="none" stroke="#d97706" strokeWidth="2" opacity="0.5" />
          <circle cx="18" cy="30" r="2" fill="#f59e0b" opacity="0.6" />
          <circle cx="30" cy="30" r="2" fill="#f59e0b" opacity="0.6" />
        </svg>
      )}
    </div>
  );
}

/* ------------------------------------------------------------
   4. Confetti burst — for order confirmation
   ------------------------------------------------------------ */
export function ConfettiBurst({ active }: { active: boolean }) {
  const [particles, setParticles] = useState<{ id: number; x: number; y: number; color: string; rot: number }[]>([]);

  useEffect(() => {
    if (!active) return;
    const colors = ["#fcd34d", "#10b981", "#3b82f6", "#e879f9", "#f472b6"];
    const p = Array.from({ length: 20 }, (_, i) => ({
      id: i,
      x: (Math.random() - 0.5) * 120,
      y: (Math.random() - 0.5) * 120,
      color: colors[i % colors.length],
      rot: Math.random() * 360,
    }));
    const t = setTimeout(() => {
      setParticles(p);
    }, 0);
    const cleanup = setTimeout(() => setParticles([]), 1200);
    return () => {
      clearTimeout(t);
      clearTimeout(cleanup);
    };
  }, [active]);

  if (!active || particles.length === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-[60]">
      {particles.map((p) => (
        <div
          key={p.id}
          className="absolute top-1/2 left-1/2 w-3 h-3 rounded-full shadow-lg"
          style={{
            transform: `translate(${p.x}px, ${p.y}px) translate(-50%, -50%) rotate(${p.rot}deg)`,
            backgroundColor: p.color,
            transition: "transform 1200ms cubic-bezier(0.16, 1, 0.3, 1), opacity 1200ms",
          }}
        />
      ))}
    </div>
  );
}

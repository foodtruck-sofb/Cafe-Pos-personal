"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";

/**
 * Kiosk Mascots & Motion Elements
 *
 * Recreates the reference video's visual language:
 * - Colorful, rounded, blob-like illustrated characters
 * - Small expressive glossed eyes, cheerful mouths, and soft blush
 * - Soft pale-blue cloud shapes separating the illustration area from content
 * - Orbiting and floating ingredient layers
 * - Pure SVG + CSS keyframes (GPU-accelerated, 60fps friendly)
 * - Zero external animation libraries
 */

/* ------------------------------------------------------------
   1. Cloud Separators & Shapes (Pale Sky Blue #eff6ff / #dbeafe / #bfdbfe)
   ------------------------------------------------------------ */
export function CloudShape({
  x = 0,
  y = 0,
  scale = 1,
  delay = 0,
  className,
}: {
  x?: number | string;
  y?: number | string;
  scale?: number;
  delay?: number;
  className?: string;
}) {
  return (
    <div
      className={cn("pointer-events-none absolute cloud-drift", className)}
      style={
        {
          left: typeof x === "number" ? `${x}px` : x,
          top: typeof y === "number" ? `${y}px` : y,
          "--cloud-scale": scale.toString(),
          animationDelay: `${delay}s`,
        } as React.CSSProperties
      }
      aria-hidden
    >
      <svg width="240" height="130" viewBox="0 0 240 130" fill="none" className="drop-shadow-sm">
        {/* Layer 1 - back deep cloud */}
        <path
          d="M35 70 C35 45 65 30 100 30 C135 30 165 48 165 70 C165 92 135 110 100 110 C65 110 35 92 35 70 Z"
          fill="#bfdbfe"
          opacity={0.35}
        />
        {/* Layer 2 - mid cloud */}
        <path
          d="M60 65 C60 45 90 35 125 35 C160 35 190 50 190 72 C190 94 160 112 125 112 C90 112 60 94 60 65 Z"
          fill="#dbeafe"
          opacity={0.5}
        />
        {/* Layer 3 - front pale cloud */}
        <path
          d="M80 60 C80 40 110 25 145 25 C180 25 210 42 210 65 C210 88 180 108 145 108 C110 108 80 88 80 60 Z"
          fill="#eff6ff"
          opacity={0.65}
        />
        {/* Fluffy top puff */}
        <circle cx="120" cy="40" r="28" fill="#eff6ff" opacity={0.6} />
        <circle cx="155" cy="48" r="24" fill="#eff6ff" opacity={0.55} />
      </svg>
    </div>
  );
}

/** Soft organic backdrop cloud shelf separating illustration from editorial text */
export function CloudShelfDivider({ className }: { className?: string }) {
  return (
    <div className={cn("pointer-events-none w-full overflow-hidden leading-none", className)} aria-hidden>
      <svg
        viewBox="0 0 1200 120"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-16 sm:h-24 md:h-28 text-white preserve-3d"
        preserveAspectRatio="none"
      >
        <path
          d="M0,0 C150,85 350,-20 500,55 C650,130 850,10 1050,70 C1150,95 1200,60 1200,60 L1200,120 L0,120 Z"
          fill="#eff6ff"
          opacity={0.4}
        />
        <path
          d="M0,30 C200,100 400,20 600,75 C800,130 1000,40 1200,85 L1200,120 L0,120 Z"
          fill="#dbeafe"
          opacity={0.3}
        />
        <path
          d="M0,50 C180,105 380,45 580,90 C780,135 980,60 1200,95 L1200,120 L0,120 Z"
          fill="currentColor"
        />
      </svg>
    </div>
  );
}

/* ------------------------------------------------------------
   2. Blob Food Characters (Tomato, Bun, Patty, Cheese, Lettuce, Fries, Drink)
   ------------------------------------------------------------ */

export type MascotKind = "tomato" | "bun" | "patty" | "cheese" | "lettuce" | "fries" | "drink";

export interface FoodMascotProps {
  kind: MascotKind;
  size?: number;
  className?: string;
  style?: React.CSSProperties;
  showShadow?: boolean;
}

export function FoodMascot({
  kind,
  size = 96,
  className,
  style,
  showShadow = true,
}: FoodMascotProps) {
  return (
    <div
      className={cn("relative inline-flex items-center justify-center select-none", className)}
      style={{ width: `${size}px`, height: `${size}px`, ...style }}
    >
      {/* Soft Contact Shadow */}
      {showShadow && (
        <div
          className="absolute -bottom-2 w-[70%] h-[14%] rounded-[100%] bg-black/10 blur-[3px] pointer-events-none"
          aria-hidden
        />
      )}

      {/* RIPE TOMATO MASCOT */}
      {kind === "tomato" && (
        <svg viewBox="0 0 100 100" width={size} height={size} fill="none" className="drop-shadow-md">
          {/* Body Blob */}
          <path
            d="M50 18 C28 18 16 34 16 56 C16 78 30 92 50 92 C70 92 84 78 84 56 C84 34 72 18 50 18 Z"
            fill="#ef4444"
          />
          {/* Top highlight glow */}
          <path
            d="M34 28 C42 22 58 22 66 28 C58 25 42 25 34 28 Z"
            fill="#fca5a5"
            opacity={0.7}
          />
          {/* Stem & Calyx Leaves */}
          <path d="M50 8 C48 14 50 18 50 18" stroke="#15803d" strokeWidth="4" strokeLinecap="round" />
          <path d="M50 18 C44 14 36 15 32 17 C36 19 44 19 50 18" fill="#16a34a" />
          <path d="M50 18 C56 14 64 15 68 17 C64 19 56 19 50 18" fill="#16a34a" />
          <path d="M50 18 C48 24 45 28 42 30 C46 27 48 22 50 18" fill="#15803d" />
          <path d="M50 18 C52 24 55 28 58 30 C54 27 52 22 50 18" fill="#15803d" />

          {/* Expressive Glossy Eyes */}
          <circle cx="37" cy="50" r="5" fill="#1e293b" />
          <circle cx="63" cy="50" r="5" fill="#1e293b" />
          <circle cx="39" cy="48" r="1.8" fill="#ffffff" />
          <circle cx="65" cy="48" r="1.8" fill="#ffffff" />

          {/* Cheerful Smile */}
          <path d="M43 60 C47 66 53 66 57 60" stroke="#1e293b" strokeWidth="2.5" strokeLinecap="round" />

          {/* Rosy Blush Cheeks */}
          <ellipse cx="29" cy="57" rx="4.5" ry="3" fill="#f87171" opacity={0.65} />
          <ellipse cx="71" cy="57" rx="4.5" ry="3" fill="#f87171" opacity={0.65} />
        </svg>
      )}

      {/* GOLDEN BRIOCHE BUN MASCOT */}
      {kind === "bun" && (
        <svg viewBox="0 0 100 100" width={size} height={size} fill="none" className="drop-shadow-md">
          {/* Rounded Dome Bun */}
          <path
            d="M18 64 C18 36 32 20 50 20 C68 20 82 36 82 64 C82 72 74 76 50 76 C26 76 18 72 18 64 Z"
            fill="#f59e0b"
          />
          <path
            d="M22 60 C24 38 36 24 50 24 C64 24 76 38 78 60 C70 56 30 56 22 60 Z"
            fill="#fbbf24"
            opacity={0.4}
          />
          {/* Sesame Seeds */}
          <ellipse cx="36" cy="34" rx="2" ry="1.2" transform="rotate(-15 36 34)" fill="#fef3c7" />
          <ellipse cx="50" cy="30" rx="2" ry="1.2" fill="#fef3c7" />
          <ellipse cx="64" cy="35" rx="2" ry="1.2" transform="rotate(20 64 35)" fill="#fef3c7" />
          <ellipse cx="44" cy="42" rx="2" ry="1.2" transform="rotate(10 44 42)" fill="#fef3c7" />
          <ellipse cx="58" cy="44" rx="2" ry="1.2" transform="rotate(-10 58 44)" fill="#fef3c7" />

          {/* Expressive Glossy Eyes */}
          <circle cx="38" cy="52" r="4.5" fill="#1e293b" />
          <circle cx="62" cy="52" r="4.5" fill="#1e293b" />
          <circle cx="40" cy="50" r="1.6" fill="#ffffff" />
          <circle cx="64" cy="50" r="1.6" fill="#ffffff" />

          {/* Cute Smile */}
          <path d="M44 60 C47 65 53 65 56 60" stroke="#78350f" strokeWidth="2.5" strokeLinecap="round" />

          {/* Blush */}
          <ellipse cx="30" cy="57" rx="4" ry="2.5" fill="#f97316" opacity={0.4} />
          <ellipse cx="70" cy="57" rx="4" ry="2.5" fill="#f97316" opacity={0.4} />
        </svg>
      )}

      {/* SIZZLE SMASH PATTY MASCOT */}
      {kind === "patty" && (
        <svg viewBox="0 0 100 100" width={size} height={size} fill="none" className="drop-shadow-md">
          {/* Savory Patty Slab */}
          <rect x="14" y="38" width="72" height="34" rx="17" fill="#78350f" />
          <rect x="18" y="40" width="64" height="20" rx="10" fill="#92400e" opacity={0.6} />

          {/* Grill Marks */}
          <line x1="28" y1="42" x2="34" y2="66" stroke="#451a03" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="44" y1="42" x2="50" y2="66" stroke="#451a03" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="60" y1="42" x2="66" y2="66" stroke="#451a03" strokeWidth="2.5" strokeLinecap="round" />

          {/* Cute Eyes */}
          <circle cx="38" cy="52" r="4" fill="#ffffff" />
          <circle cx="62" cy="52" r="4" fill="#ffffff" />
          <circle cx="39" cy="52" r="2.2" fill="#1e293b" />
          <circle cx="63" cy="52" r="2.2" fill="#1e293b" />
          <circle cx="40" cy="51" r="0.8" fill="#ffffff" />
          <circle cx="64" cy="51" r="0.8" fill="#ffffff" />

          {/* Cheerful Mouth */}
          <path d="M45 61 Q50 67 55 61" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" fill="none" />
        </svg>
      )}

      {/* MELTY CHEDDAR CHEESE MASCOT */}
      {kind === "cheese" && (
        <svg viewBox="0 0 100 100" width={size} height={size} fill="none" className="drop-shadow-md">
          {/* Triangular Melt Cheese Slice */}
          <path
            d="M20 32 L80 32 C82 32 84 34 83 36 L68 76 C66 80 62 82 58 80 L52 76 C48 73 44 76 40 78 L34 81 C30 83 26 80 24 76 L17 36 C16 34 18 32 20 32 Z"
            fill="#fbbf24"
          />
          {/* Drips */}
          <path d="M30 68 C30 76 34 76 34 68" fill="#f59e0b" />
          <path d="M54 70 C54 82 59 82 59 70" fill="#f59e0b" />

          {/* Cheese Holes */}
          <ellipse cx="32" cy="42" rx="4" ry="3" fill="#d97706" opacity={0.35} />
          <ellipse cx="68" cy="46" rx="3.5" ry="2.5" fill="#d97706" opacity={0.35} />
          <circle cx="48" cy="64" r="3" fill="#d97706" opacity={0.35} />

          {/* Happy Eyes */}
          <circle cx="42" cy="48" r="4" fill="#1e293b" />
          <circle cx="58" cy="48" r="4" fill="#1e293b" />
          <circle cx="43" cy="46.5" r="1.5" fill="#ffffff" />
          <circle cx="59" cy="46.5" r="1.5" fill="#ffffff" />

          {/* Smug Smile */}
          <path d="M46 56 Q50 61 54 56" stroke="#78350f" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      )}

      {/* CRISP GARDEN LETTUCE MASCOT */}
      {kind === "lettuce" && (
        <svg viewBox="0 0 100 100" width={size} height={size} fill="none" className="drop-shadow-md">
          {/* Wavy Ruffled Leaves */}
          <path
            d="M18 55 C12 40 24 25 36 30 C42 20 58 20 64 30 C76 25 88 40 82 55 C88 70 74 85 62 80 C50 90 38 85 30 78 C16 82 12 70 18 55 Z"
            fill="#10b981"
          />
          <path
            d="M26 55 C22 44 32 34 40 38 C46 30 58 30 62 38 C70 34 78 44 74 55 C78 65 68 74 60 70 C52 76 44 74 38 68 C28 72 24 64 26 55 Z"
            fill="#34d399"
            opacity={0.4}
          />

          {/* Bright Eyes */}
          <circle cx="40" cy="50" r="4.5" fill="#064e3b" />
          <circle cx="60" cy="50" r="4.5" fill="#064e3b" />
          <circle cx="42" cy="48.5" r="1.6" fill="#ffffff" />
          <circle cx="62" cy="48.5" r="1.6" fill="#ffffff" />

          {/* Smile */}
          <path d="M46 59 Q50 64 54 59" stroke="#064e3b" strokeWidth="2.5" strokeLinecap="round" />

          {/* Cheeks */}
          <circle cx="34" cy="56" r="3.5" fill="#6ee7b7" opacity={0.6} />
          <circle cx="66" cy="56" r="3.5" fill="#6ee7b7" opacity={0.6} />
        </svg>
      )}

      {/* CRISPY FRIES BOX MASCOT */}
      {kind === "fries" && (
        <svg viewBox="0 0 100 100" width={size} height={size} fill="none" className="drop-shadow-md">
          {/* Golden Fries sticking out */}
          <rect x="30" y="16" width="6" height="34" rx="2" fill="#fbbf24" />
          <rect x="40" y="10" width="7" height="40" rx="2" fill="#f59e0b" />
          <rect x="52" y="14" width="6" height="36" rx="2" fill="#fbbf24" />
          <rect x="62" y="20" width="6" height="30" rx="2" fill="#f59e0b" />

          {/* Red Fries Box */}
          <path d="M22 44 L28 88 C28 90 30 92 32 92 L68 92 C70 92 72 90 72 88 L78 44 C78 42 76 40 74 40 L26 40 C24 40 22 42 22 44 Z" fill="#ef4444" />
          {/* Curved Box Opening */}
          <path d="M26 42 Q50 54 74 42" stroke="#dc2626" strokeWidth="3" fill="#b91c1c" />

          {/* Box Mascot Eyes */}
          <circle cx="42" cy="64" r="4" fill="#ffffff" />
          <circle cx="58" cy="64" r="4" fill="#ffffff" />
          <circle cx="43" cy="64" r="2.2" fill="#1e293b" />
          <circle cx="59" cy="64" r="2.2" fill="#1e293b" />

          {/* Box Smile */}
          <path d="M47 73 Q50 77 53 73" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      )}

      {/* CRAFTED DRINK / SHAKE MASCOT */}
      {kind === "drink" && (
        <svg viewBox="0 0 100 100" width={size} height={size} fill="none" className="drop-shadow-md">
          {/* Straw */}
          <path d="M60 10 L52 30" stroke="#ef4444" strokeWidth="5" strokeLinecap="round" />
          <path d="M52 30 L50 36" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" />

          {/* Cup Dome Lid */}
          <path d="M30 36 C30 24 70 24 70 36 Z" fill="#e0f2fe" opacity={0.8} />

          {/* Cup Body */}
          <path d="M30 36 L36 88 C36 90 38 92 40 92 L60 92 C62 92 64 90 64 88 L70 36 Z" fill="#0284c7" />
          <path d="M34 42 L38 84 C38 86 40 88 42 88 L58 88 C60 88 62 86 62 84 L66 42 Z" fill="#38bdf8" opacity={0.4} />

          {/* Cup Eyes */}
          <circle cx="45" cy="58" r="3.5" fill="#ffffff" />
          <circle cx="55" cy="58" r="3.5" fill="#ffffff" />
          <circle cx="45" cy="58" r="1.8" fill="#0f172a" />
          <circle cx="55" cy="58" r="1.8" fill="#0f172a" />

          {/* Smile */}
          <path d="M47 68 Q50 72 53 68" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
        </svg>
      )}
    </div>
  );
}

/* ------------------------------------------------------------
   3. Exploded Hero Burger Presentation (Scene C)
   Staggered assembling layers with 2.5D elevation and orbiting toppings
   ------------------------------------------------------------ */
export function HeroBurgerExploded({
  size = 280,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <div
      className={cn("relative flex items-center justify-center select-none pointer-events-none", className)}
      style={{ width: `${size}px`, height: `${size}px` }}
    >
      {/* Soft Contact Base Shadow */}
      <div className="absolute bottom-6 w-44 h-8 rounded-full bg-black/15 blur-md" />

      {/* Orbiting Ingredient Accents (Reference-style playful clustering) */}
      <div
        className="absolute ft-orbit-float"
        style={{ "--orbit-x": "-80px", "--orbit-y": "-60px", "--orbit-r": "-15deg" } as React.CSSProperties}
      >
        <FoodMascot kind="tomato" size={54} />
      </div>
      <div
        className="absolute ft-orbit-float"
        style={{ "--orbit-x": "85px", "--orbit-y": "-40px", "--orbit-r": "18deg", animationDelay: "1.2s" } as React.CSSProperties}
      >
        <FoodMascot kind="cheese" size={50} />
      </div>
      <div
        className="absolute ft-orbit-float"
        style={{ "--orbit-x": "-75px", "--orbit-y": "45px", "--orbit-r": "12deg", animationDelay: "2.4s" } as React.CSSProperties}
      >
        <FoodMascot kind="lettuce" size={48} />
      </div>

      {/* Central Exploded Stack */}
      <div className="relative flex flex-col items-center justify-center gap-1.5 w-full h-full">
        {/* Layer 1: Top Brioche Bun */}
        <div
          className="ft-hero-layer z-50 drop-shadow-xl"
          style={{ "--layer-off-y": "-35px", animationDelay: "150ms" } as React.CSSProperties}
        >
          <svg width="180" height="75" viewBox="0 0 180 75" fill="none">
            <path
              d="M15 70 C15 25 50 10 90 10 C130 10 165 25 165 70 C165 74 155 75 90 75 C25 75 15 74 15 70 Z"
              fill="#f59e0b"
            />
            <path
              d="M25 65 C28 32 60 16 90 16 C120 16 152 32 155 65 C135 60 45 60 25 65 Z"
              fill="#fbbf24"
              opacity={0.5}
            />
            {/* Sesame Seeds */}
            <ellipse cx="60" cy="30" rx="3" ry="1.8" transform="rotate(-15 60 30)" fill="#fef3c7" />
            <ellipse cx="90" cy="24" rx="3" ry="1.8" fill="#fef3c7" />
            <ellipse cx="120" cy="32" rx="3" ry="1.8" transform="rotate(20 120 32)" fill="#fef3c7" />
            <ellipse cx="75" cy="45" rx="3" ry="1.8" transform="rotate(10 75 45)" fill="#fef3c7" />
            <ellipse cx="105" cy="46" rx="3" ry="1.8" transform="rotate(-10 105 46)" fill="#fef3c7" />
            {/* Eyes on Top Bun */}
            <circle cx="78" cy="54" r="4.5" fill="#1e293b" />
            <circle cx="102" cy="54" r="4.5" fill="#1e293b" />
            <circle cx="80" cy="52" r="1.5" fill="#ffffff" />
            <circle cx="104" cy="52" r="1.5" fill="#ffffff" />
            <path d="M86 62 Q90 66 94 62" stroke="#78350f" strokeWidth="2.5" strokeLinecap="round" />
          </svg>
        </div>

        {/* Layer 2: Crisp Wavy Lettuce */}
        <div
          className="ft-hero-layer z-40 -mt-3 drop-shadow-md"
          style={{ "--layer-off-y": "-15px", animationDelay: "300ms" } as React.CSSProperties}
        >
          <svg width="190" height="36" viewBox="0 0 190 36" fill="none">
            <path
              d="M10 18 C20 8 35 24 50 14 C65 6 80 22 95 14 C110 6 125 22 140 14 C155 8 170 24 180 18 C185 24 180 30 170 32 C150 36 40 36 20 32 C10 30 5 24 10 18 Z"
              fill="#10b981"
            />
            <path
              d="M25 18 C40 12 55 24 70 18 C85 12 100 24 115 18 C130 12 145 24 165 18"
              stroke="#34d399"
              strokeWidth="2.5"
              fill="none"
              strokeLinecap="round"
            />
          </svg>
        </div>

        {/* Layer 3: Melty Cheddar Cheese */}
        <div
          className="ft-hero-layer z-30 -mt-2 drop-shadow-md"
          style={{ "--layer-off-y": "0px", animationDelay: "450ms" } as React.CSSProperties}
        >
          <svg width="186" height="34" viewBox="0 0 186 34" fill="none">
            <path
              d="M15 8 L171 8 C175 8 177 12 174 15 L160 28 C158 30 154 30 152 28 L142 18 L125 32 C122 34 118 33 116 30 L108 18 L80 32 C77 34 73 33 71 30 L62 18 L38 30 C35 32 31 30 30 26 L22 14 C20 10 22 8 26 8 Z"
              fill="#fbbf24"
            />
          </svg>
        </div>

        {/* Layer 4: Sizzle Smash Patty */}
        <div
          className="ft-hero-layer z-20 -mt-3 drop-shadow-lg"
          style={{ "--layer-off-y": "15px", animationDelay: "600ms" } as React.CSSProperties}
        >
          <svg width="176" height="38" viewBox="0 0 176 38" fill="none">
            <rect x="8" y="4" width="160" height="30" rx="15" fill="#78350f" />
            <rect x="14" y="6" width="148" height="18" rx="9" fill="#92400e" opacity={0.6} />
            <line x1="35" y1="8" x2="45" y2="28" stroke="#451a03" strokeWidth="2.5" strokeLinecap="round" />
            <line x1="70" y1="8" x2="80" y2="28" stroke="#451a03" strokeWidth="2.5" strokeLinecap="round" />
            <line x1="105" y1="8" x2="115" y2="28" stroke="#451a03" strokeWidth="2.5" strokeLinecap="round" />
            <line x1="140" y1="8" x2="150" y2="28" stroke="#451a03" strokeWidth="2.5" strokeLinecap="round" />
          </svg>
        </div>

        {/* Layer 5: Bottom Toasted Bun */}
        <div
          className="ft-hero-layer z-10 -mt-2 drop-shadow-md"
          style={{ "--layer-off-y": "30px", animationDelay: "750ms" } as React.CSSProperties}
        >
          <svg width="168" height="36" viewBox="0 0 168 36" fill="none">
            <path
              d="M12 6 C12 6 25 28 84 28 C143 28 156 6 156 6 L12 6 Z"
              fill="#d97706"
            />
            <path
              d="M10 4 L158 4 C162 4 164 7 162 10 L156 22 C150 30 120 34 84 34 C48 34 18 30 12 22 L6 10 C4 7 6 4 10 4 Z"
              fill="#f59e0b"
            />
          </svg>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------
   4. Floating Sparkles & Ingredient Accents
   ------------------------------------------------------------ */
export function SparkleAccent({
  x,
  y,
  delay = 0,
  size = 14,
  color = "#f59e0b",
}: {
  x: number | string;
  y: number | string;
  delay?: number;
  size?: number;
  color?: string;
}) {
  return (
    <div
      className="absolute pointer-events-none float-accent select-none"
      style={{
        left: typeof x === "number" ? `${x}px` : x,
        top: typeof y === "number" ? `${y}px` : y,
        animationDelay: `${delay}s`,
      }}
      aria-hidden
    >
      <svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
        <path d="M12 0L14.59 9.41L24 12L14.59 14.59L12 24L9.41 14.59L0 12L9.41 9.41L12 0Z" />
      </svg>
    </div>
  );
}

/* ------------------------------------------------------------
   5. Backward-Compatible Components (Chef, Truck, ConfettiBurst)
   ------------------------------------------------------------ */
export function ChefMascot({ className }: { className?: string }) {
  return (
    <div className={cn("relative inline-block select-none", className)}>
      <FoodMascot kind="bun" size={110} />
    </div>
  );
}

export function TruckMascot({ className }: { className?: string }) {
  return (
    <div className={cn("relative inline-block select-none", className)}>
      <svg
        width="150"
        height="110"
        viewBox="0 0 160 120"
        className="block drop-shadow-lg truck-bounce"
        aria-hidden
      >
        <circle cx="38" cy="92" r="12" fill="#1f2937" />
        <circle cx="38" cy="92" r="5" fill="#9ca3af" />
        <circle cx="122" cy="92" r="12" fill="#1f2937" />
        <circle cx="122" cy="92" r="5" fill="#9ca3af" />
        <path
          d="M20 40 Q20 25 35 25 Q55 25 70 35 Q90 35 105 25 Q125 25 130 35 Q140 35 140 45 L140 90 Q140 98 132 98 L28 98 Q20 98 20 90 Z"
          fill="#14382a"
          stroke="#0d261d"
          strokeWidth="2"
        />
        <path d="M35 25 Q70 20 105 25" fill="none" stroke="#fcd34d" strokeWidth="4" strokeLinecap="round" />
        <rect x="50" y="48" width="50" height="30" rx="4" fill="#e0f2fe" stroke="#0ea5e9" strokeWidth="2" />
        <circle cx="95" cy="62" r="10" fill="#fbcfe8" stroke="#e879f9" strokeWidth="2" />
        <circle cx="92" cy="59" r="2" fill="#111827" />
        <circle cx="98" cy="59" r="2" fill="#111827" />
        <path d="M92 65 Q95 68 98 65" fill="none" stroke="#111827" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </div>
  );
}

export function IngredientMascot({
  type,
  size = "md",
  className,
  style,
}: {
  type: "tomato" | "broccoli" | "cheese" | "bun";
  size?: "sm" | "md" | "lg";
  className?: string;
  style?: React.CSSProperties;
}) {
  const pixelMap = { sm: 36, md: 52, lg: 68 };
  const kindMap: Record<string, MascotKind> = {
    tomato: "tomato",
    broccoli: "lettuce",
    cheese: "cheese",
    bun: "bun",
  };
  return (
    <FoodMascot
      kind={kindMap[type] || "tomato"}
      size={pixelMap[size]}
      className={className}
      style={style}
    />
  );
}

export function ConfettiBurst({ active }: { active: boolean }) {
  const [particles, setParticles] = useState<{ id: number; x: number; y: number; color: string; rot: number }[]>([]);

  useEffect(() => {
    if (!active) return;
    const colors = ["#fcd34d", "#10b981", "#3b82f6", "#e879f9", "#f472b6"];
    const p = Array.from({ length: 24 }, (_, i) => ({
      id: i,
      x: (Math.random() - 0.5) * 160,
      y: (Math.random() - 0.5) * 160,
      color: colors[i % colors.length],
      rot: Math.random() * 360,
    }));
    const t = setTimeout(() => setParticles(p), 0);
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
          className="absolute top-1/2 left-1/2 w-3.5 h-3.5 rounded-full shadow-lg"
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

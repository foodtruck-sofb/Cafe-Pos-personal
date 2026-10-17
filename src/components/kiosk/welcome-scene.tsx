"use client";

import { ChevronRight, Sparkles } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * KioskWelcomeScene — reference-inspired animated welcome hero for the food truck kiosk.
 *
 * Motion language (adapted from the reference video):
 *   - Blob-like SVG food characters with expressive eyes
 *   - Pale cloud shapes separating illustration from text
 *   - Heavy rounded typography with clear hierarchy
 *   - Floating, bouncing, scaling and overlapping elements
 *   - Staggered entrances on mount; seamless idle loops
 *   - Coordinated scene transition into ordering
 *
 * Business logic is fully preserved: clicking the CTA calls onStartOrder
 * which sets step = "menu" in CustomerOrderApp — no cart, payment or API
 * logic is touched here.
 */

interface KioskWelcomeSceneProps {
  businessName: string;
  welcomeMessage?: string | null;
  pickupInstructions?: string | null;
  onStartOrder: () => void;
  mode: "kiosk" | "qr";
}

type FoodCharacter = {
  id: string;
  type: "tomato" | "broccoli" | "cheese" | "bun";
  x: number;
  y: number;
  size: number;
  delay: number;
  floatDelay: number;
  rotate: number;
  color: string;
  eyeColor: string;
};

const FOOD_CHARACTERS: FoodCharacter[] = [
  {
    id: "tomato",
    type: "tomato",
    x: -60,
    y: 40,
    size: 70,
    delay: 100,
    floatDelay: 0,
    rotate: -8,
    color: "#ef4444",
    eyeColor: "#111827",
  },
  {
    id: "broccoli",
    type: "broccoli",
    x: 20,
    y: -10,
    size: 90,
    delay: 250,
    floatDelay: 0.5,
    rotate: 5,
    color: "#16a34a",
    eyeColor: "#111827",
  },
  {
    id: "cheese",
    type: "cheese",
    x: 140,
    y: 60,
    size: 60,
    delay: 400,
    floatDelay: 1,
    rotate: -3,
    color: "#fcd34d",
    eyeColor: "#111827",
  },
  {
    id: "bun",
    type: "bun",
    x: 80,
    y: -20,
    size: 80,
    delay: 550,
    floatDelay: 1.5,
    rotate: 2,
    color: "#fcd34d",
    eyeColor: "#111827",
  },
];

/* ------------------------------------------------------------
   Cloud shape — pale separating element
   ------------------------------------------------------------ */
function Cloud({ x, y, scale, delay }: { x: number; y: number; scale: number; delay: number }) {
  return (
    <div
      className={cn("pointer-events-none absolute cloud-drift")}
      style={{
        left: x,
        top: y,
        "--cloud-scale": scale.toString(),
        animationDelay: `${delay}s`,
      } as React.CSSProperties}
    >
      <svg width="200" height="120" viewBox="0 0 200 120" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path
          d="M30 60 C30 40 55 25 85 25 C115 25 140 40 140 60 C140 80 115 95 85 95 C55 95 30 80 30 60 Z"
          fill="#bfdbfe"
          opacity={0.5}
        />
        <path
          d="M50 55 C50 40 75 30 105 30 C135 30 160 45 160 65 C160 85 135 100 105 100 C75 100 50 85 50 55 Z"
          fill="#dbeafe"
          opacity={0.4}
        />
        <path
          d="M70 50 C70 35 95 25 125 25 C155 25 180 40 180 60 C180 80 155 95 125 95 C95 95 70 80 70 50 Z"
          fill="#eff6ff"
          opacity={0.3}
        />
      </svg>
    </div>
  );
}

/* ------------------------------------------------------------
   Food character — SVG blob with eyes
   ------------------------------------------------------------ */
function FoodCharacter({ char }: { char: FoodCharacter }) {
  return (
    <div
      className="absolute pointer-events-none"
      style={{
        left: `${char.x}px`,
        top: `${char.y}px`,
        width: `${char.size}px`,
        height: `${char.size}px`,
        animation: `float-char ${3 + char.floatDelay}s ${char.floatDelay}s ease-in-out infinite`,
        animationDelay: `${char.delay}ms`,
        transform: `rotate(${char.rotate}deg)`,
      }}
    >
      <svg
        width={char.size}
        height={char.size}
        viewBox="0 0 100 100"
        className="drop-shadow-lg"
        style={{ "--start-rot": `${char.rotate}deg` } as React.CSSProperties}
      >
        {/* Character body blob */}
        <path
          d="M20 50 Q10 70 30 85 Q50 95 70 85 Q90 70 80 50 Q85 30 60 20 Q40 10 20 50 Z"
          fill={char.color}
          opacity={0.9}
        />
        {/* Highlight */}
        <path
          d="M30 40 Q35 30 45 40 Q35 50 30 40 Z"
          fill="white"
          opacity={0.3}
        />
        {/* Eyes */}
        <circle cx="35" cy="35" r="6" fill={char.eyeColor} />
        <circle cx="65" cy="35" r="6" fill={char.eyeColor} />
        {/* Eye shine */}
        <circle cx="37" cy="33" r="2" fill="white" />
        <circle cx="67" cy="33" r="2" fill="white" />
        {/* Smile */}
        <path d="M40 55 Q50 65 60 55" fill="none" stroke={char.eyeColor} strokeWidth="3" strokeLinecap="round" />
        {/* Cheeks */}
        <circle cx="32" cy="52" r="4" fill="white" opacity={0.3} />
        <circle cx="68" cy="52" r="4" fill="white" opacity={0.3} />
      </svg>
    </div>
  );
}

/* ------------------------------------------------------------
   Decorative ingredient accent (small geometric shape)
   ------------------------------------------------------------ */
function IngredientAccent({
  type,
  x,
  y,
  delay,
  color,
}: {
  type: "circle" | "leaf" | "dot";
  x: number;
  y: number;
  delay: number;
  color: string;
}) {
  const shapes: Record<string, string> = {
    circle: "M0 0 Q5 -5 10 0 Q5 5 0 0 Z",
    leaf: "M0 5 Q5 0 10 5 Q5 10 0 5 Z",
    dot: "M2 2 Q4 2 6 2 Q4 4 2 2 Z",
  };

  return (
    <div
      className="absolute pointer-events-none"
      style={{
        left: `${x}px`,
        top: `${y}px`,
        width: "12px",
        height: "12px",
        animation: `float-accent ${2.5 + (delay * 0.7)}s ${delay}s ease-in-out infinite`,
        transform: `rotate(${delay * 60}deg)`,
      }}
    >
      <svg width="12" height="12" viewBox="0 0 10 10" fill={color} opacity={0.6}>
        <path d={shapes[type]} />
      </svg>
    </div>
  );
}

export function KioskWelcomeScene({
  businessName,
  welcomeMessage,
  pickupInstructions,
  onStartOrder,
  mode,
}: KioskWelcomeSceneProps) {
  const isLandscape = typeof window !== "undefined" && window.innerWidth > window.innerHeight;

  return (
    <div
      className={cn(
        "relative flex flex-1 overflow-hidden min-h-dvh",
        isLandscape
          ? "flex-row bg-canvas"
          : "flex-col bg-gradient-to-b from-brand-950 via-brand-900 to-brand-950 text-white",
      )}
    >
      {/* ========================================================
          ILLUSTRATION AREA (top / left)
          ======================================================== */}
      <div
        className={cn(
          "relative flex-1 flex items-center justify-center overflow-hidden px-4 sm:px-6",
          isLandscape ? "h-full max-w-[55%] border-r border-brand-900/20" : "h-[60%]",
        )}
      >
        {/* Background clouds (pale separating shapes) */}
        <Cloud x={-60} y={-20} scale={1} delay={0} />
        <Cloud x={120} y={40} scale={0.8} delay={1.5} />
        <Cloud x={20} y={120} scale={1.1} delay={3} />
        {isLandscape && (
          <>
            <Cloud x={-40} y={100} scale={0.9} delay={0.5} />
            <Cloud x={180} y={-30} scale={1} delay={2} />
          </>
        )}

        {/* Decorative ingredient accents */}
        {FOOD_CHARACTERS.map((c, i) => (
          <>
            <IngredientAccent
              key={c.id + "-accent-1"}
              type="circle"
              x={c.x + 20}
              y={c.y - 30}
              delay={i * 0.3}
              color={c.color}
            />
            <IngredientAccent
              key={c.id + "-accent-2"}
              type="leaf"
              x={c.x - 30}
              y={c.y + 20}
              delay={i * 0.4 + 0.5}
              color="#10b981"
            />
          </>
        ))}
        {isLandscape ? (
          <>
            <IngredientAccent type="dot" x={50} y={200} delay={0} color="#fcd34d" />
            <IngredientAccent type="dot" x={350} y={280} delay={0.7} color="#10b981" />
          </>
        ) : null}

        {/* Food characters — staggered entrance, floating loop */}
        <div className="relative w-full h-full">
          {FOOD_CHARACTERS.map((char) => (
            <FoodCharacter key={char.id} char={char} />
          ))}
        </div>

        {/* Entrance overlay — fades out on mount for staggered reveal */}
        <div
          className="absolute inset-0 bg-gradient-to-b from-brand-950 via-brand-900 to-brand-950/80 z-10"
          style={{
            opacity: 0,
            transition: "opacity 1.2s ease-out",
            pointerEvents: "none",
          }}
        />
      </div>

      {/* ========================================================
          TEXT AREA (bottom / right)
          ======================================================== */}
      <div
        className={cn(
          "relative flex flex-col items-center justify-center px-6 sm:px-8 py-4 sm:py-6 gap-4 z-20",
          isLandscape ? "h-full max-w-[45%] p-8 text-white" : "h-[40%] p-4 sm:p-6 text-white",
        )}
      >
        {/* Small badge */}
        <div
          className={cn(
            "inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-4 py-1.5 text-sm font-semibold tracking-wide text-emerald-300 backdrop-blur-sm",
            "ft-fade-in",
            "transition-opacity duration-700",
          )}
          style={{ animationDelay: "300ms" }}
        >
          <Sparkles className="size-4" /> Freshly prepared on the truck
        </div>

        {/* Headline — heavy rounded typography */}
        <h1
          className={cn(
            "text-center font-black tracking-tight font-[family-name:var(--font-display)] drop-shadow-lg",
            "sm:text-6xl text-4xl leading-tight",
            "ft-slide-up",
            "transition-all duration-700 ease-out",
          )}
          style={{ animationDelay: "500ms" }}
        >
          {welcomeMessage || `Welcome to ${businessName}`}
        </h1>

        {/* Supporting message */}
        <p
          className={cn(
            "text-center text-lg text-brand-200 sm:text-xl max-w-md leading-relaxed drop-shadow",
            "ft-fade-in",
            "transition-all duration-700 ease-out",
          )}
          style={{ animationDelay: "750ms" }}
        >
          Order directly from our kitchen and skip the queue.
        </p>

        {/* Primary CTA */}
        <button
          onClick={onStartOrder}
          className={cn(
            "group relative flex w-full max-w-md items-center justify-center gap-3 rounded-3xl bg-accent-500 py-6 sm:py-7 text-2xl sm:text-3xl font-bold text-white shadow-2xl shadow-accent-500/40 ft-press transition-all",
            "hover:bg-accent-600 hover:shadow-accent-500/50 active:scale-98",
            "ft-scale-in",
            "transition-all duration-500 ease-out",
          )}
          style={{ animationDelay: "1000ms" }}
          aria-label="Tap to start ordering"
        >
          <span>Tap to {mode === "kiosk" ? "Start Order" : "Order"}</span>
          <ChevronRight className="size-6 sm:size-7 transition-transform group-hover:translate-x-1" />
        </button>

        {/* 3-step process indicator */}
        <div
          className={cn(
            "grid grid-cols-3 gap-3 pt-4 sm:pt-6 text-xs sm:text-sm",
            "ft-reveal",
            "transition-opacity duration-700 ease-out",
          )}
          style={{ animationDelay: "1.2s" }}
        >
          <div className="flex flex-col items-center gap-1.5 rounded-2xl border border-white/10 bg-white/5 p-3 sm:p-4 text-center">
            <span className="flex size-7 sm:size-8 items-center justify-center rounded-full bg-emerald-500/20 font-bold text-emerald-300">
              1
            </span>
            <span className="font-medium">Browse menu</span>
          </div>
          <div className="flex flex-col items-center gap-1.5 rounded-2xl border border-white/10 bg-white/5 p-3 sm:p-4 text-center">
            <span className="flex size-7 sm:size-8 items-center justify-center rounded-full bg-emerald-500/20 font-bold text-emerald-300">
              2
            </span>
            <span className="font-medium">Customize meal</span>
          </div>
          <div className="flex flex-col items-center gap-1.5 rounded-2xl border border-white/10 bg-white/5 p-3 sm:p-4 text-center">
            <span className="flex size-7 sm:size-8 items-center justify-center rounded-full bg-emerald-500/20 font-bold text-emerald-300">
              3
            </span>
            <span className="font-medium">Pick up with #</span>
          </div>
        </div>

        {/* Pickup instructions */}
        <p
          className={cn(
            "text-center text-xs text-brand-300/70 max-w-md leading-relaxed",
            "ft-fade-in",
            "transition-all duration-500 ease-out",
          )}
          style={{ animationDelay: "1.5s" }}
        >
          {pickupInstructions || "Pay at the counter · Collect your fresh food when your order number is called"}
        </p>
      </div>
    </div>
  );
}

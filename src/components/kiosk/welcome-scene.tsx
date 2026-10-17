"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { ChevronRight, Sparkles, Flame, Star, UtensilsCrossed } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  CloudShape,
  CloudShelfDivider,
  FoodMascot,
  HeroBurgerExploded,
  SparkleAccent,
  type MascotKind,
} from "./mascots";
import type { ChannelMenu, MenuProduct } from "@/server/services/menu";
import { formatMoney } from "@/lib/money";

/**
 * KioskWelcomeScene — Reference-inspired animated motion experience.
 *
 * Visual & Motion Design:
 * - 9.7-second continuous narrative cycle across 3 scenes:
 *     Scene A: Welcome Hero with floating mascots, drifting clouds, and rounded typography
 *     Scene B: Food Discovery carousel with signature items and floating ingredient clusters
 *     Scene C: Hero Dish Showcase with 2.5D exploded burger layers & orbiting toppings
 * - Scene D: Coordinated smooth transition into the interactive kiosk menu grid
 * - Intelligent responsive layout for both portrait (1080x1920) and landscape (1920x1080) kiosks
 * - Zero touch blocking: all decorative layers have pointer-events-none
 * - Business logic invariant: ordering, cart, and payment state are completely preserved
 */

export interface KioskWelcomeSceneProps {
  businessName: string;
  welcomeMessage?: string | null;
  pickupInstructions?: string | null;
  onStartOrder: (targetCategoryId?: string) => void;
  mode: "kiosk" | "qr";
  menu?: ChannelMenu | null;
}

type SceneId = "welcome" | "discovery" | "hero";

interface MascotConfig {
  id: string;
  kind: MascotKind;
  xPercent: number;
  yPercent: number;
  size: number;
  rot: number;
  delay: number;
  floatDelay: number;
}

const WELCOME_MASCOTS: MascotConfig[] = [
  { id: "bun", kind: "bun", xPercent: 50, yPercent: 44, size: 110, rot: 0, delay: 100, floatDelay: 0 },
  { id: "tomato", kind: "tomato", xPercent: 22, yPercent: 40, size: 84, rot: -8, delay: 220, floatDelay: 0.6 },
  { id: "cheese", kind: "cheese", xPercent: 78, yPercent: 42, size: 80, rot: 10, delay: 340, floatDelay: 1.2 },
  { id: "patty", kind: "patty", xPercent: 32, yPercent: 72, size: 82, rot: 4, delay: 460, floatDelay: 1.8 },
  { id: "lettuce", kind: "lettuce", xPercent: 68, yPercent: 74, size: 76, rot: -6, delay: 580, floatDelay: 2.2 },
];

export function KioskWelcomeScene({
  businessName,
  welcomeMessage,
  pickupInstructions,
  onStartOrder,
  mode,
  menu,
}: KioskWelcomeSceneProps) {
  const [currentScene, setCurrentScene] = useState<SceneId>("welcome");
  const [isTransitioningOut, setIsTransitioningOut] = useState(false);
  const [userInteracted, setUserInteracted] = useState(false);
  const sceneTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Extract featured products from menu if available
  const featuredProducts = menu?.categories.flatMap((c) => c.products).filter((p) => p.available) ?? [];
  const heroProduct: MenuProduct | undefined = featuredProducts[0];
  const currency = menu?.currency || "INR";
  const locale = menu?.locale || "en-IN";

  // Cycle scenes automatically every 3.24s (total loop ~9.72 seconds matching reference video)
  const nextScene = useCallback(() => {
    setCurrentScene((prev) => {
      if (prev === "welcome") return "discovery";
      if (prev === "discovery") return "hero";
      return "welcome";
    });
  }, []);

  useEffect(() => {
    // If the customer manually clicked scene dots, pause auto-rotation for 8 seconds
    const intervalTime = userInteracted ? 8000 : 3240;
    sceneTimerRef.current = setInterval(nextScene, intervalTime);
    return () => {
      if (sceneTimerRef.current) clearInterval(sceneTimerRef.current);
    };
  }, [nextScene, userInteracted]);

  const handleSceneSelect = (scene: SceneId) => {
    setUserInteracted(true);
    setCurrentScene(scene);
  };

  const handleStartOrder = (categoryId?: string) => {
    if (isTransitioningOut) return;
    setIsTransitioningOut(true);
    // Coordinated smooth exit: allow elements to glide up before setting step = "menu"
    setTimeout(() => {
      onStartOrder(categoryId);
    }, 280);
  };

  return (
    <div
      className={cn(
        "relative flex flex-1 w-full min-h-dvh overflow-hidden select-none",
        "bg-gradient-to-b from-[#e0f2fe] via-[#f0f9ff] to-[#ffffff] text-slate-900",
        "lg:flex-row flex-col",
        isTransitioningOut ? "opacity-0 scale-[0.98] transition-all duration-300 ease-in" : "opacity-100 scale-100",
      )}
    >
      {/* ========================================================
          BACKGROUND CLOUD ATMOSPHERE (Fluid drifting sky layers)
          ======================================================== */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden z-0" aria-hidden>
        <CloudShape x="-5%" y="6%" scale={1.25} delay={0} />
        <CloudShape x="72%" y="12%" scale={1.1} delay={2.5} />
        <CloudShape x="28%" y="45%" scale={0.9} delay={4.8} />
        <CloudShape x="82%" y="65%" scale={1.3} delay={1.2} />
        <CloudShape x="-2%" y="78%" scale={1.15} delay={3.6} />

        {/* Ambient floating sparkles */}
        <SparkleAccent x="18%" y="18%" delay={0} size={16} color="#fbbf24" />
        <SparkleAccent x="82%" y="28%" delay={1.4} size={18} color="#f59e0b" />
        <SparkleAccent x="24%" y="62%" delay={2.1} size={14} color="#10b981" />
        <SparkleAccent x="76%" y="78%" delay={0.8} size={16} color="#ef4444" />
      </div>

      {/* ========================================================
          STAGE 1: ANIMATED ILLUSTRATION AREA (Top in Portrait / Left in Landscape)
          ======================================================== */}
      <div
        className={cn(
          "relative z-10 flex flex-col items-center justify-center overflow-hidden",
          "lg:w-[54%] w-full lg:h-full h-[52vh] sm:h-[56vh]",
          "p-4 sm:p-8",
        )}
      >
        {/* SCENE A: WELCOME HERO MASCOTS */}
        {currentScene === "welcome" && (
          <div className="relative w-full max-w-md h-full max-h-[380px] flex items-center justify-center ft-scene-fade-in">
            {/* Ambient central pedestal glow */}
            <div className="absolute w-56 h-56 rounded-full bg-white/70 blur-2xl pointer-events-none" />

            {/* Mascots positioned in a playful, overlapping cluster */}
            {WELCOME_MASCOTS.map((m) => (
              <div
                key={m.id}
                className="absolute pointer-events-none drop-shadow-lg"
                style={{
                  left: `${m.xPercent}%`,
                  top: `${m.yPercent}%`,
                  transform: "translate(-50%, -50%)",
                }}
              >
                <div
                  className="ft-spring-bounce"
                  style={{
                    animationDelay: `${m.delay}ms`,
                  }}
                >
                  <div
                    style={
                      {
                        animation: `float-char ${3.5 + m.floatDelay}s ${m.floatDelay}s ease-in-out infinite`,
                        "--start-rot": `${m.rot}deg`,
                      } as React.CSSProperties
                    }
                  >
                    <FoodMascot kind={m.kind} size={m.size} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* SCENE B: FOOD DISCOVERY (Clustering Signature Category Cards) */}
        {currentScene === "discovery" && (
          <div className="relative w-full max-w-lg h-full max-h-[380px] flex flex-col items-center justify-center ft-scene-fade-in">
            <div className="text-center mb-3">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold tracking-wide uppercase bg-emerald-100 text-emerald-800 border border-emerald-300">
                <Flame className="size-3.5 fill-emerald-600 text-emerald-600" /> Made Fresh To Order
              </span>
            </div>

            {/* 3 Staggered Signature Cards */}
            <div className="grid grid-cols-3 gap-3 sm:gap-4 w-full px-2">
              <div
                onClick={() => handleStartOrder()}
                className="group relative flex flex-col items-center bg-white/90 backdrop-blur-md rounded-3xl p-3.5 sm:p-4 border-2 border-emerald-200/60 shadow-lg shadow-emerald-900/5 cursor-pointer ft-spring-bounce hover:scale-105 active:scale-95 transition-transform"
                style={{ animationDelay: "100ms" }}
              >
                <div className="size-16 sm:size-20 flex items-center justify-center">
                  <FoodMascot kind="bun" size={72} />
                </div>
                <span className="mt-2 text-sm sm:text-base font-black text-slate-800 text-center tracking-tight">
                  Smash Burgers
                </span>
                <span className="text-[11px] font-semibold text-emerald-600">Grilled Hot</span>
              </div>

              <div
                onClick={() => handleStartOrder()}
                className="group relative flex flex-col items-center bg-white/90 backdrop-blur-md rounded-3xl p-3.5 sm:p-4 border-2 border-amber-200/60 shadow-lg shadow-amber-900/5 cursor-pointer ft-spring-bounce hover:scale-105 active:scale-95 transition-transform -translate-y-2"
                style={{ animationDelay: "220ms" }}
              >
                <div className="size-16 sm:size-20 flex items-center justify-center">
                  <FoodMascot kind="fries" size={72} />
                </div>
                <span className="mt-2 text-sm sm:text-base font-black text-slate-800 text-center tracking-tight">
                  Loaded Fries
                </span>
                <span className="text-[11px] font-semibold text-amber-600">Crispy & Seasoned</span>
              </div>

              <div
                onClick={() => handleStartOrder()}
                className="group relative flex flex-col items-center bg-white/90 backdrop-blur-md rounded-3xl p-3.5 sm:p-4 border-2 border-sky-200/60 shadow-lg shadow-sky-900/5 cursor-pointer ft-spring-bounce hover:scale-105 active:scale-95 transition-transform"
                style={{ animationDelay: "340ms" }}
              >
                <div className="size-16 sm:size-20 flex items-center justify-center">
                  <FoodMascot kind="drink" size={72} />
                </div>
                <span className="mt-2 text-sm sm:text-base font-black text-slate-800 text-center tracking-tight">
                  Craft Shakes
                </span>
                <span className="text-[11px] font-semibold text-sky-600">Chilled & Thick</span>
              </div>
            </div>
          </div>
        )}

        {/* SCENE C: SIGNATURE HERO FOOD PRESENTATION */}
        {currentScene === "hero" && (
          <div className="relative w-full max-w-md h-full max-h-[380px] flex flex-col items-center justify-center ft-scene-fade-in">
            {/* Exploded Assembling 2.5D Burger with Orbiting Toppings */}
            <HeroBurgerExploded size={260} />

            {/* Hero Dish Badge */}
            <div
              className="mt-2 px-4 py-1.5 rounded-full bg-white/95 backdrop-blur-md border border-amber-300 shadow-md flex items-center gap-2 cursor-pointer hover:scale-105 active:scale-95 transition-transform"
              onClick={() => handleStartOrder()}
            >
              <Star className="size-4 fill-amber-500 text-amber-500" />
              <span className="text-xs sm:text-sm font-extrabold text-slate-800">
                {heroProduct?.displayName || "The Truffle Smash Double"}
              </span>
              <span className="text-xs font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                {heroProduct?.variants[0]?.priceLabel || formatMoney(heroProduct?.variants[0]?.pricePaise || 24000, currency, locale)}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* ========================================================
          CLOUD SHELF DIVIDER (Transition separator between visual & text)
          Visible on mobile portrait to smoothly merge sky into white card
          ======================================================== */}
      <div className="lg:hidden w-full relative z-20 -my-6">
        <CloudShelfDivider className="text-white drop-shadow-sm" />
      </div>

      {/* ========================================================
          STAGE 2: EDITORIAL & ACTION AREA (Bottom in Portrait / Right in Landscape)
          ======================================================== */}
      <div
        className={cn(
          "relative z-30 flex flex-col justify-between bg-white text-slate-900",
          "lg:w-[46%] w-full lg:h-full flex-1",
          "px-6 sm:px-10 lg:px-12 py-6 sm:py-8 lg:py-12",
          "shadow-2xl shadow-slate-900/10 lg:border-l lg:border-slate-100",
        )}
      >
        {/* Top Header / Badge */}
        <div className="flex items-center justify-between gap-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-300/80 bg-amber-50 px-3.5 py-1 text-xs sm:text-sm font-bold tracking-tight text-amber-800 shadow-sm">
            <Sparkles className="size-3.5 fill-amber-500 text-amber-500" />
            <span>Self-Service Kiosk</span>
          </div>

          <div className="text-xs font-bold tracking-wide uppercase text-slate-400">
            {businessName}
          </div>
        </div>

        {/* Dynamic Editorial Headline & Supporting Message */}
        <div className="my-auto py-4 sm:py-6">
          {currentScene === "welcome" && (
            <div className="ft-scene-fade-in">
              <h1 className="text-3xl sm:text-5xl lg:text-5xl font-black tracking-tight text-slate-950 font-[family-name:var(--font-display)] leading-[1.1]">
                {welcomeMessage || "Craving something hot & crispy?"}
              </h1>
              <p className="mt-3 text-base sm:text-lg text-slate-600 leading-relaxed font-medium max-w-lg">
                Fresh ingredients, hand-smashed patties, and made-to-order sides. Order right here and skip the line!
              </p>
            </div>
          )}

          {currentScene === "discovery" && (
            <div className="ft-scene-fade-in">
              <h1 className="text-3xl sm:text-5xl lg:text-5xl font-black tracking-tight text-slate-950 font-[family-name:var(--font-display)] leading-[1.1]">
                Explore our signature menu
              </h1>
              <p className="mt-3 text-base sm:text-lg text-slate-600 leading-relaxed font-medium max-w-lg">
                Burgers, crispy sides, and cold shakes customized just the way you like them.
              </p>
            </div>
          )}

          {currentScene === "hero" && (
            <div className="ft-scene-fade-in">
              <h1 className="text-3xl sm:text-5xl lg:text-5xl font-black tracking-tight text-slate-950 font-[family-name:var(--font-display)] leading-[1.1]">
                Meet our Chef&apos;s Special
              </h1>
              <p className="mt-3 text-base sm:text-lg text-slate-600 leading-relaxed font-medium max-w-lg">
                Double smash patties, molten aged cheddar, and house relish between toasted golden brioche.
              </p>
            </div>
          )}

          {/* Quick Category Chips Preview */}
          {menu?.categories && menu.categories.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-5">
              {menu.categories.slice(0, 4).map((c) => (
                <button
                  key={c.id}
                  onClick={() => handleStartOrder(c.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-slate-100 hover:bg-amber-100 hover:text-amber-900 text-slate-700 transition-colors border border-slate-200/80 active:scale-95"
                >
                  <UtensilsCrossed className="size-3 text-slate-500" />
                  {c.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Bottom Actions & Scene Navigation */}
        <div className="space-y-4 pt-2">
          {/* PRIMARY PROMINENT CTA PILL */}
          <button
            onClick={() => handleStartOrder()}
            className={cn(
              "w-full flex items-center justify-between px-6 sm:px-8 py-5 sm:py-6 rounded-3xl",
              "bg-gradient-to-r from-amber-500 via-amber-500 to-amber-600 text-white font-black text-xl sm:text-2xl",
              "shadow-xl shadow-amber-500/35 hover:shadow-2xl hover:shadow-amber-500/50 hover:brightness-105 active:scale-[0.98]",
              "ft-shimmer-glow transition-all duration-200",
            )}
            aria-label="Tap to start order"
          >
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-2xl bg-white/20">
                <UtensilsCrossed className="size-5" />
              </span>
              <span>{mode === "kiosk" ? "Tap to Start Order" : "Browse Menu"}</span>
            </div>
            <div className="flex size-10 items-center justify-center rounded-2xl bg-white/20">
              <ChevronRight className="size-6 stroke-[3]" />
            </div>
          </button>

          {/* 3-Dot Scene Indicator Bar for Interactive Navigation */}
          <div className="flex items-center justify-between pt-1 text-xs text-slate-500">
            <div className="flex items-center gap-2">
              <button
                onClick={() => handleSceneSelect("welcome")}
                className={cn(
                  "h-2.5 rounded-full transition-all duration-300",
                  currentScene === "welcome" ? "w-8 bg-amber-500" : "w-2.5 bg-slate-200 hover:bg-slate-300",
                )}
                aria-label="Scene 1: Welcome"
              />
              <button
                onClick={() => handleSceneSelect("discovery")}
                className={cn(
                  "h-2.5 rounded-full transition-all duration-300",
                  currentScene === "discovery" ? "w-8 bg-amber-500" : "w-2.5 bg-slate-200 hover:bg-slate-300",
                )}
                aria-label="Scene 2: Menu highlights"
              />
              <button
                onClick={() => handleSceneSelect("hero")}
                className={cn(
                  "h-2.5 rounded-full transition-all duration-300",
                  currentScene === "hero" ? "w-8 bg-amber-500" : "w-2.5 bg-slate-200 hover:bg-slate-300",
                )}
                aria-label="Scene 3: Featured dish"
              />
              <span className="text-[11px] font-semibold text-slate-400 ml-1">
                {currentScene === "welcome" ? "Welcome" : currentScene === "discovery" ? "Highlights" : "Signature"}
              </span>
            </div>

            <span className="text-[11px] font-medium text-slate-400">
              {pickupInstructions || "Pay at counter · Pick up at window"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

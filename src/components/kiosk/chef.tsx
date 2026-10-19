"use client";

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { Mascot } from "page-mascot";
import { cn } from "@/lib/cn";
import { styles } from "./kiosk-motion";

export type ChefHandle = {
  /** Celebrate (hop + one of the mascot's own happy faces) with an optional speech bubble. */
  cheer: (message?: string) => void;
};

const CHEF_DIRECTIONS = "/mascots/chef-directions.webp";
const CHEF_REACTIONS = "/mascots/chef-reactions.webp";
const HOP: Keyframe[] = [
  { transform: "translateY(0)", easing: "ease-out" },
  { transform: "translateY(-16px)", offset: 0.35, easing: "ease-in" },
  { transform: "translateY(0)", offset: 0.6, easing: "ease-out" },
  { transform: "translateY(-6px)", offset: 0.78, easing: "ease-in" },
  { transform: "translateY(0)" },
];

/**
 * The page-mascot chef, untouched inside decorative layers.
 * Head tracking (fine pointers only) and tap reactions are page-mascot's own behaviour; `cheer()` re-uses it by
 * clicking the mascot's button, since the component has no API for triggering expressions.
 */
export function KioskChef({
  ref,
  size = 160,
  greeting,
  float = true,
  className,
}: {
  ref?: Ref<ChefHandle>;
  size?: number;
  /** Speech bubble shown once after the entrance. */
  greeting?: string;
  float?: boolean;
  className?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [bubble, setBubble] = useState<string | null>(null);
  const [cheerKey, setCheerKey] = useState(0);
  const timers = useRef<number[]>([]);

  const later = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms));
  const say = (text: string, ms = 2200) => {
    setBubble(text);
    later(ms, () => setBubble(null));
  };

  useImperativeHandle(ref, () => ({
    cheer: (message) => {
      host.current?.querySelector("button")?.click();
      setCheerKey((k) => k + 1);
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        host.current?.animate(HOP, { duration: 650, easing: "linear" });
      }
      if (message) say(message, 1600);
    },
  }));

  useEffect(() => {
    if (greeting) later(900, () => say(greeting, 3200));
    const pending = timers.current;
    return () => pending.forEach(window.clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- greeting is shown once on mount
  }, []);

  return (
    <div className={cn(styles.chefRoot, styles.chefEnter, className)} style={{ width: size }}>
      <div className={float ? styles.chefFloat : undefined}>
        <div ref={host} className="relative">
          {cheerKey ? <span key={cheerKey} className={styles.chefHalo} aria-hidden /> : null}
          <Mascot directions={CHEF_DIRECTIONS} reactions={CHEF_REACTIONS} size={size} label="our food truck chef" />
        </div>
      </div>
      {float ? <span className={styles.chefShadow} aria-hidden /> : null}
      {bubble ? (
        <span key={bubble} className={styles.bubble} role="status">
          {bubble}
        </span>
      ) : null}
    </div>
  );
}

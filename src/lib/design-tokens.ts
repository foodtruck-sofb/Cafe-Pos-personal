/**
 * Shared design tokens for the food-truck ordering experience.
 *
 * These mirror the CSS variables defined in src/app/globals.css (@theme block)
 * so components and JS-driven styles stay in sync with the design system.
 *
 * Keep this file in sync with globals.css when adding/renaming tokens.
 */

export const tokens = {
  /* ---------- Color ---------- */
  color: {
    brand: {
      50: "#eef6f2",
      100: "#d5eadf",
      200: "#acd4bf",
      300: "#7bb79a",
      400: "#4f9877",
      500: "#2f7a5a",
      600: "#236247",
      700: "#1d4a3a",
      800: "#14382c",
      900: "#0d261d",
      950: "#071610",
    },
    accent: {
      50: "#fff8eb",
      100: "#feecc7",
      400: "#f6ad3b",
      500: "#ee8f12",
      600: "#d2700c",
    },
    surface: "#ffffff",
    canvas: "#f7f9f7",
    ink: "#141c17",
    muted: "#58685e",
    line: "#e2e8e3",

    /* Semantic */
    success: "#2f7a5a",      // brand-500
    warn: "#d2700c",         // accent-600 (amber)
    error: "#dc2626",        // red-600
  },

  /* ---------- Typography (font sizes, rem) ---------- */
  fontSize: {
    xs: "0.75rem",      // 12px
    sm: "0.875rem",     // 14px
    base: "1rem",       // 16px
    lg: "1.125rem",     // 18px
    xl: "1.25rem",      // 20px
    "2xl": "1.5rem",    // 24px
    "3xl": "1.875rem",  // 30px
    "4xl": "2.25rem",   // 36px
    "5xl": "3rem",      // 48px (kiosk order numbers)
    "6xl": "3.75rem",   // 60px (kiosk order numbers, large)
    "7xl": "4.5rem",    // 72px
    "8xl": "6rem",      // 96px
  },
  lineHeight: {
    tight: "1.25",
    snug: "1.375",
    normal: "1.5",
    relaxed: "1.75",
  },
  fontWeight: {
    medium: 500,
    semibold: 600,
    bold: 700,
    extrabold: 800,
    black: 900,
  },

  /* ---------- Spacing (px, rem) ---------- */
  space: {
    0: "0",
    1: "0.25rem",   // 4px
    1.5: "0.375rem", // 6px
    2: "0.5rem",    // 8px
    2.5: "0.625rem", // 10px
    3: "0.75rem",   // 12px
    3.5: "0.875rem", // 14px
    4: "1rem",      // 16px
    5: "1.25rem",   // 20px
    6: "1.5rem",    // 24px
    8: "2rem",      // 32px
    10: "2.5rem",   // 40px
    12: "3rem",     // 48px
    16: "4rem",     // 64px
    20: "5rem",     // 80px
    24: "6rem",     // 96px
  },

  /* ---------- Border radius ---------- */
  radius: {
    sm: "0.375rem",   // 6px
    md: "0.5rem",     // 8px
    lg: "0.75rem",    // 12px
    xl: "1rem",       // 16px
    "2xl": "1.5rem",  // 24px
    "3xl": "2rem",    // 32px
    full: "9999px",
  },

  /* ---------- Shadows ---------- */
  shadow: {
    xs: "0 1px 2px 0 rgb(20 28 23 / 0.04)",
    sm: "0 1px 3px 0 rgb(20 28 23 / 0.06), 0 1px 2px -1px rgb(20 28 23 / 0.04)",
    md: "0 4px 6px -1px rgb(20 28 23 / 0.08), 0 2px 4px -2px rgb(20 28 23 / 0.04)",
    lg: "0 10px 15px -3px rgb(20 28 23 / 0.08), 0 4px 6px -4px rgb(20 28 23 / 0.04)",
    xl: "0 20px 25px -5px rgb(20 28 23 / 0.06), 0 8px 10px -6px rgb(20 28 23 / 0.04)",
  },

  /* ---------- Motion (ms / easing) ---------- */
  motion: {
    /* Small interactions: button press, hover, toggle */
    instant: 75,
    quick: 150,
    base: 200,
    /* Larger transitions: page enter, cart slide, drawer */
    slow: 250,
    slower: 300,
    max: 350,
    easing: "cubic-bezier(0.22, 1, 0.36, 1)",
    easingEaseOut: "cubic-bezier(0.4, 0, 0.2, 1)",
    easingEaseIn: "cubic-bezier(0.4, 0, 1, 1)",
    easingSpring: "cubic-bezier(0.34, 1.56, 0.64, 1)",
    easingSpringSoft: "cubic-bezier(0.175, 0.885, 0.32, 1.275)",
    /* Stagger delays (ms) */
    staggerQuick: 60,
    staggerBase: 90,
    staggerSlow: 140,
  },

  /* ---------- Z-index ---------- */
  zIndex: {
    hide: -1,
    auto: "auto",
    base: 0,
    docked: 10,
    dropdown: 100,
    sticky: 300,
    banner: 400,
    overlay: 500,
    modal: 600,
    popover: 700,
    toast: 800,
    cursor: 900,
  },
} as const;

/** A motion "preset" for a timed CSS transition on transform + opacity (performant). */
export function motionPreset(durationMs: keyof typeof tokens.motion = "base") {
  const d = tokens.motion[durationMs];
  return `transform ${d}ms ${tokens.motion.easing}, opacity ${d}ms ${tokens.motion.easing}`;
}

/** Class-name helper for a performant pressed/active state. */
export const pressedStyle = "active:scale-[0.97] active:bg-brand-50/60";

export type TokenColor = (typeof tokens.color)[keyof typeof tokens.color];

const LOWER = "abcdefghijkmnopqrstuvwxyz";
const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const DIGITS = "23456789";
const SYMBOLS = "!@#$%^&*-_+?";
const ALL_CHARS = LOWER + UPPER + DIGITS + SYMBOLS;

function randomIndex(max: number): number {
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x1_0000_0000 / max) * max;
  let value: number;
  do {
    crypto.getRandomValues(buf);
    value = buf[0]!;
  } while (value >= limit);
  return value % max;
}

/**
 * Generates a cryptographically random password that satisfies `validatePassword`
 * (at least 10 characters, mixed character classes, and unambiguous glyphs).
 */
export function generateStrongPassword(length = 16): string {
  const targetLength = Math.max(10, Math.min(64, Math.floor(length)));
  const chars: string[] = [
    LOWER[randomIndex(LOWER.length)]!,
    UPPER[randomIndex(UPPER.length)]!,
    DIGITS[randomIndex(DIGITS.length)]!,
    SYMBOLS[randomIndex(SYMBOLS.length)]!,
  ];

  while (chars.length < targetLength) {
    chars.push(ALL_CHARS[randomIndex(ALL_CHARS.length)]!);
  }

  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1);
    const tmp = chars[i]!;
    chars[i] = chars[j]!;
    chars[j] = tmp;
  }

  return chars.join("");
}

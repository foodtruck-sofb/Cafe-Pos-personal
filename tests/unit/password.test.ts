import { describe, expect, it } from "vitest";
import { generateStrongPassword } from "@/lib/password";
import { PASSWORD_MIN, validatePassword } from "@/server/services/auth";

describe("generateStrongPassword", () => {
  it("generates a 16-character password by default that passes validatePassword", () => {
    const pw = generateStrongPassword();
    expect(pw).toHaveLength(16);
    expect(validatePassword(pw)).toBeNull();
  });

  it("enforces at least PASSWORD_MIN characters even if a smaller length is requested", () => {
    const pw = generateStrongPassword(4);
    expect(pw.length).toBeGreaterThanOrEqual(PASSWORD_MIN);
    expect(validatePassword(pw)).toBeNull();
  });

  it("includes lowercase, uppercase, digit, and symbol characters", () => {
    for (let i = 0; i < 20; i++) {
      const pw = generateStrongPassword();
      expect(pw).toMatch(/[a-z]/);
      expect(pw).toMatch(/[A-Z]/);
      expect(pw).toMatch(/[0-9]/);
      expect(pw).toMatch(/[!@#$%^&*\-_+?]/);
    }
  });

  it("produces distinct passwords across calls", () => {
    const generated = new Set(Array.from({ length: 20 }, () => generateStrongPassword()));
    expect(generated.size).toBe(20);
  });
});

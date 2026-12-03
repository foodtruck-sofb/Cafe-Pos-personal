import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";

describe("SEC-06: PWA manifest and app icons", () => {
  it("returns required metadata and references existing icon files", () => {
    const m = manifest();
    expect(m.name).toBe("Food Truck Manager");
    expect(m.short_name).toBe("Food Truck");
    expect(m.start_url).toBe("/dashboard");
    expect(m.display).toBe("standalone");
    expect(m.theme_color).toBe("#194432");
    expect(m.background_color).toBe("#f6f3ec");
    expect(Array.isArray(m.icons) && m.icons.length >= 4).toBe(true);

    expect(fs.existsSync(path.resolve("src/app/favicon.ico"))).toBe(true);
    expect(fs.existsSync(path.resolve("src/app/icon.svg"))).toBe(true);
    expect(fs.existsSync(path.resolve("src/app/apple-icon.png"))).toBe(true);
    expect(fs.existsSync(path.resolve("public/icons/icon-192.png"))).toBe(true);
    expect(fs.existsSync(path.resolve("public/icons/icon-512.png"))).toBe(true);
    expect(fs.existsSync(path.resolve("public/icons/icon-maskable-512.png"))).toBe(true);
  });
});

import { expect, test } from "@playwright/test";

const REDUCED_MOTION_EXPECTED = {
  "--duration-spring-fast": "0ms",
  "--scale-press": "1",
  "--scale-press-chip": "1",
  "--scale-press-icon": "1",
  "--scale-active-chip": "1",
  "--duration-ui": "0ms",
  "--duration-spring-default": "0ms",
  "--resize-dur": "0ms",
} as const;

const DEFAULT_DURATION_MS_EXPECTED = {
  "--duration-spring-fast": 320,
  "--duration-ui": 200,
  "--duration-spring-default": 420,
  "--resize-dur": 300,
} as const;

const DEFAULT_SCALE_EXPECTED = {
  "--scale-press": "0.95",
  "--scale-press-chip": "0.94",
  "--scale-press-icon": "0.94",
  "--scale-active-chip": "1.02",
} as const;

const TOKEN_NAMES = Object.keys(REDUCED_MOTION_EXPECTED) as Array<
  keyof typeof REDUCED_MOTION_EXPECTED
>;

/** Parses a CSS time value (e.g. "320ms", ".32s", "0ms") into milliseconds. */
function parseDurationMs(value: string): number {
  const trimmed = value.trim();
  if (trimmed.endsWith("ms")) {
    return Number.parseFloat(trimmed.slice(0, -2));
  }
  if (trimmed.endsWith("s")) {
    return Math.round(Number.parseFloat(trimmed.slice(0, -1)) * 1000);
  }
  return Number.NaN;
}

test.describe("Reduced-motion root custom properties", () => {
  test("resolves reduced-motion durations to 0ms and press scales to 1 under prefers-reduced-motion: reduce", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/", { waitUntil: "networkidle" });

    const computed = await page.evaluate((names) => {
      const rootStyle = window.getComputedStyle(document.documentElement);
      const result: Record<string, string> = {};
      for (const name of names) {
        result[name] = rootStyle.getPropertyValue(name).trim();
      }
      return result;
    }, TOKEN_NAMES);

    for (const [token, expected] of Object.entries(REDUCED_MOTION_EXPECTED)) {
      expect(
        computed[token],
        `Expected ${token} to resolve to ${expected} under prefers-reduced-motion: reduce`
      ).toBe(expected);
    }
  });

  test("preserves canonical motion durations and press scales under default motion preferences", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/", { waitUntil: "networkidle" });

    const computed = await page.evaluate((names) => {
      const rootStyle = window.getComputedStyle(document.documentElement);
      const result: Record<string, string> = {};
      for (const name of names) {
        result[name] = rootStyle.getPropertyValue(name).trim();
      }
      return result;
    }, TOKEN_NAMES);

    for (const [token, expectedMs] of Object.entries(
      DEFAULT_DURATION_MS_EXPECTED
    )) {
      expect(
        parseDurationMs(computed[token]),
        `Expected ${token} (${computed[token]}) to equal ${expectedMs}ms under default motion`
      ).toBe(expectedMs);
    }

    for (const [token, expected] of Object.entries(DEFAULT_SCALE_EXPECTED)) {
      expect(
        Number.parseFloat(computed[token]),
        `Expected ${token} to equal ${expected} under default motion`
      ).toBeCloseTo(Number.parseFloat(expected), 4);
    }
  });
});

import { palettes } from "../src/components/shell/palettes";
import { describe, expect, it } from "vitest";
import { paletteTokens } from "./support/palette-tokens";

const themes = palettes
  .map(({ id }) => id)
  .flatMap((palette) =>
    ["dark", "light"].map((mode) => {
      const light = mode === "light" ? '[data-theme="light"]' : "";
      const base = ":root";
      const custom = base + '[data-palette="' + palette + '"]';
      return {
        name: palette + " " + mode,
        tokens: {
          ...paletteTokens(base),
          ...(light && paletteTokens(base + light)),
          ...(palette !== "sea" && paletteTokens(custom)),
          ...(palette !== "sea" && light && paletteTokens(custom + light)),
        } as Record<string, string>,
      };
    }),
  );

function channels(hex: string): number[] {
  return hex
    .slice(1)
    .match(/../g)!
    .map((channel) => parseInt(channel, 16) / 255);
}
function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((value) =>
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(first: string, second: string): number {
  const a = luminance(first),
    b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
function interpolate(first: string, second: string, fraction: number): string {
  const a = channels(first),
    b = channels(second);
  return (
    "#" +
    a
      .map((value, index) =>
        Math.round((value * (1 - fraction) + b[index] * fraction) * 255)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}

const surfaces = [
  "background",
  "sidebar",
  "card",
  "popover",
  "muted",
  "secondary",
  "accent",
  "selected",
  "sidebar-accent",
];

describe.each(themes)("$name management theme contrast", ({ tokens }) => {
  it("keeps normal text readable across common and selected surfaces", () => {
    for (const foreground of [
      "foreground",
      "muted-foreground",
      "link",
      "warning",
      "destructive",
      "success",
      "info",
      "sky",
      "rose",
      ...(tokens.highlight ? ["highlight"] : []),
    ]) {
      for (const surface of surfaces)
        expect(
          contrast(tokens[foreground], tokens[surface]),
          `${foreground} on ${surface}`,
        ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps primary actions, navigation and status labels readable", () => {
    const pairs = [
      ["primary-foreground", tokens.primary],
      ["primary-foreground", tokens["primary-end"]],
      // Also keep labels readable on a translucent primary surface.
      [
        "primary-foreground",
        interpolate(tokens.background, tokens.primary, 0.8),
      ],
      ["sidebar-foreground", tokens.sidebar],
      ["sidebar-accent-foreground", tokens["sidebar-accent"]],
      ["warning", tokens["warning-muted"]],
      ["destructive", tokens["destructive-muted"]],
      ["success", tokens["success-muted"]],
      ["info", tokens["info-muted"]],
    ];
    for (const [foreground, surface] of pairs)
      expect(
        contrast(tokens[foreground], surface),
        `${foreground} on ${surface}`,
      ).toBeGreaterThanOrEqual(4.5);
  });

  it("distinguishes input boundaries and keyboard focus", () => {
    for (const surface of ["background", "card", "popover"])
      expect(
        contrast(tokens.input, tokens[surface]),
        `input border on ${surface}`,
      ).toBeGreaterThanOrEqual(3);
    for (const surface of surfaces)
      expect(
        contrast(tokens.ring, tokens[surface]),
        `focus ring on ${surface}`,
      ).toBeGreaterThanOrEqual(3);
  });

  it("keeps the whole wordmark gradient readable, including intermediate colors", () => {
    const stops = ["brand-violet", "brand-pink", "brand-apricot"];
    for (let segment = 0; segment < stops.length - 1; segment++)
      for (let step = 0; step <= 20; step++) {
        const color = interpolate(
          tokens[stops[segment]],
          tokens[stops[segment + 1]],
          step / 20,
        );
        expect(contrast(color, tokens.sidebar)).toBeGreaterThanOrEqual(4.5);
      }
  });
});

describe("Palette highlights", () => {
  it.each(themes.filter(({ tokens }) => tokens.highlight))(
    "keeps the active icon readable on the selected gradient in $name",
    ({ tokens }) => {
      const tint = interpolate(tokens.selected, tokens.primary, 0.1);
      expect(contrast(tokens.highlight, tint)).toBeGreaterThanOrEqual(4.5);
      expect(tokens.highlight).not.toBe(tokens.warning);
      expect(tokens.highlight).not.toBe(tokens.primary);
    },
  );
});

describe.each(
  themes.filter(({ name }) => /^(aurora|graphite|monochrome) /.test(name)),
)("$name accent contrast", ({ tokens }) => {
  it("distinguishes progress, checked fields and tinted task icons", () => {
    const control = tokens["control-accent"] ?? tokens.primary;
    for (const surface of ["card", "background", "muted"]) {
      expect(contrast(control, tokens[surface])).toBeGreaterThanOrEqual(3);
    }
    for (const shade of ["chart-1", "chart-2", "chart-3", "chart-4"]) {
      const tint = interpolate(tokens.card, tokens[shade], 0.15);
      expect(contrast(tokens[shade], tint), shade).toBeGreaterThanOrEqual(3);
    }
  });
});

/** Perceptual distance (OKLab, times 100). Under about 5 reads as one colour. */
function distance(first: string, second: string): number {
  const lab = (hex: string) => {
    const [r, g, b] = channels(hex).map((value) =>
      value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
    );
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
  };
  const [a, b] = [lab(first), lab(second)];
  return 100 * Math.hypot(...a.map((value, index) => value - b[index]));
}

describe.each(themes)("$name chart colours", ({ tokens }) => {
  const charts = [1, 2, 3, 4, 5].map((n) => tokens[`chart-${n}`]);
  it("can be told apart from each other and from the panel", () => {
    charts.forEach((colour, i) => {
      for (const surface of ["card", "background"])
        expect(
          contrast(colour, tokens[surface]),
          `chart-${i + 1} on ${surface}`,
        ).toBeGreaterThanOrEqual(2.95);
      charts
        .slice(0, i)
        .forEach((other, j) =>
          expect(
            distance(colour, other),
            `chart-${j + 1} beside chart-${i + 1}`,
          ).toBeGreaterThanOrEqual(7.5),
        );
    });
  });
});

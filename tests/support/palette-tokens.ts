import { readFileSync } from "node:fs";

const css = readFileSync("src/app/globals.css", "utf8");

// Collect six-digit color declarations from shared and individual root rules
// in stylesheet order. Keep missing palette values visible to the office tests.
const rules = [...css.matchAll(/^(:root[^{]+)\{([^{}]*)\}/gm)];
export function paletteTokens(selector: string): Record<string, string> {
  const blocks = rules.filter(([, selectors]) =>
    selectors.trim().split(/,\s*/).includes(selector),
  );
  if (!blocks.length) throw new Error("Missing theme " + selector);
  return Object.fromEntries(
    blocks.flatMap(([, , block]) =>
      Array.from(
        block.matchAll(/--([\w-]+):\s*(#[a-f\d]{6})\s*;/gi),
        ([, key, value]) => [key, value],
      ),
    ),
  );
}

import { palettes } from "../src/components/shell/palettes";
import { paletteTokens } from "./support/palette-tokens";
import { describe, expect, it } from "vitest";
import {
  readOfficePalette,
  seaGlass,
} from "../src/components/office/office-materials";

describe("office materials and the shared appearance palette", () => {
  it.each(palettes.map(({ id }) => id))(
    "reads the %s colors used in the office",
    (name) => {
      const selector =
        name === "sea" ? ":root" : `:root[data-palette="${name}"]`;
      const values = paletteTokens(selector);
      const palette = readOfficePalette({
        getPropertyValue: (key) => values[key.slice(2)] ?? "",
      });
      for (const [key, paint] of Object.entries(palette)) {
        expect(values[key]).toBe("#" + paint.toString(16).padStart(6, "0"));
      }
      if (name === "sea") expect(palette).toEqual(seaGlass);
    },
  );

  it("keeps valid accents when a token is absent or malformed", () => {
    const palette = readOfficePalette({
      getPropertyValue: (key) => {
        if (key === "--lagoon") return "  #01Ab23 ";
        if (key === "--depth") return "#111111oops";
        return "";
      },
    });
    expect(palette).toEqual({ ...seaGlass, lagoon: 0x01ab23 });
    expect(seaGlass.lagoon).not.toBe(palette.lagoon);
  });
});

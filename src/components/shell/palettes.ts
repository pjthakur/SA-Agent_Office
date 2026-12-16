// Keep the first entry as the default for server rendering and fresh sessions.
export const palettes = [
  {
    id: "sapphire",
    name: "Sapphire",
    colors: ["#001233", "#023E7D", "#0466C8", "#979DAC", "#FFB86B"],
  },
  {
    id: "aurora",
    name: "Aurora",
    colors: [
      "#006466",
      "#065A60",
      "#0B525B",
      "#144552",
      "#1B3A4B",
      "#212F45",
      "#272640",
      "#312244",
      "#3E1F47",
      "#4D194D",
    ],
  },
  {
    id: "graphite",
    name: "Graphite",
    colors: ["#212529", "#495057", "#ADB5BD", "#F8F9FA", "#FF6B35"],
  },
  {
    id: "monochrome",
    name: "Monochrome",
    colors: ["#212529", "#495057", "#6C757D", "#CED4DA", "#F8F9FA"],
  },
  {
    id: "sea",
    name: "Sea Glass",
    colors: ["#264653", "#2A9D8F", "#E9C46A", "#F4A261", "#E76F51"],
  },
  {
    id: "arctic",
    name: "Arctic Tide",
    colors: ["#023047", "#219EBC", "#8ECAE6", "#FFB703", "#FB8500"],
  },
  {
    id: "sage",
    name: "Sage Mist",
    colors: ["#CCD5AE", "#E9EDC9", "#FEFAE0", "#FAEDCD", "#D4A373"],
  },
] as const;

export const defaultPalette = palettes[0].id;
export type PaletteId = (typeof palettes)[number]["id"];

export function paletteId(value: string | null): PaletteId {
  return palettes.find((palette) => palette.id === value)?.id ?? defaultPalette;
}

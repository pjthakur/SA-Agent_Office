"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { Check, Palette } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

import { palettes, paletteId, type PaletteId } from "./palettes";

type Glass = "on" | "off";

function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    // Defaults cover private windows that disallow browser storage.
    return null;
  }
}
const savedTheme = () => (read("sa-theme") === "light" ? "light" : "dark");
const savedPalette = () => paletteId(read("sa-palette"));
const savedGlass = (): Glass => (read("sa-glass") === "off" ? "off" : "on");

function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // The current session still supports changes when storage is disabled.
  }
}

/** Share one choice between the sign-in screen, workspace and phone drawer. */
export function useAppearance() {
  const [theme, setTheme] = useState<"light" | "dark">(savedTheme);
  const [palette, setPalette] = useState<PaletteId>(savedPalette);
  const [glass, setGlass] = useState<Glass>(savedGlass);

  // Another tab can change these too.
  useEffect(() => {
    function sync(event: StorageEvent) {
      if (
        event.key &&
        !["sa-theme", "sa-palette", "sa-glass"].includes(event.key)
      )
        return;
      setTheme(savedTheme());
      setPalette(savedPalette());
      setGlass(savedGlass());
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.palette = palette;
    document.documentElement.dataset.glass = glass;
  }, [theme, palette, glass]);

  function chooseTheme(value: string) {
    if (value !== "light" && value !== "dark") return;
    setTheme(value);
    save("sa-theme", value);
  }

  return {
    theme,
    chooseTheme,
    toggleTheme: () => chooseTheme(theme === "dark" ? "light" : "dark"),
    palette,
    glass,
    choosePalette(value: string) {
      const id = paletteId(value);
      setPalette(id);
      save("sa-palette", id);
    },
    chooseGlass(enabled: boolean) {
      const value = enabled ? "on" : "off";
      setGlass(value);
      save("sa-glass", value);
    },
  };
}

export type AppearanceSettings = ReturnType<typeof useAppearance>;

const itemClass =
  "flex min-h-12 cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium outline-none data-highlighted:bg-accent data-highlighted:ring-2 data-highlighted:ring-ring data-highlighted:ring-inset";

export function PaletteSwatch({
  palette,
  className,
}: {
  palette: (typeof palettes)[number];
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 20"
      preserveAspectRatio="none"
      shapeRendering="crispEdges"
      className={cn(
        "h-5 shrink-0 rounded-md ring-1 ring-foreground/10",
        className,
      )}
    >
      {palette.colors.map((color, i) => (
        <rect
          key={color}
          x={(i * 100) / palette.colors.length}
          width={100 / palette.colors.length}
          height="20"
          fill={color}
        />
      ))}
    </svg>
  );
}

export function Appearance({
  settings,
  sidebar = false,
  login = false,
}: {
  settings: AppearanceSettings;
  sidebar?: boolean;
  login?: boolean;
}) {
  const { palette, glass, choosePalette, chooseGlass } = settings;
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <Button
          variant="ghost"
          aria-label="Appearance"
          title="Appearance"
          className={
            login
              ? "min-h-11"
              : sidebar
                ? "min-h-11 w-full justify-start gap-3 px-2 xs:hidden"
                : "h-10 rounded-full text-muted-foreground hover:text-foreground max-xs:hidden max-xl:size-10 max-xl:p-0 max-lg:size-11 touch:max-xl:size-11 touch:h-11 [&>svg]:size-[1.125rem]"
          }
        >
          <Palette aria-hidden="true" />
          <span className={sidebar || login ? undefined : "max-xl:hidden"}>
            Appearance
          </span>
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          aria-label="Appearance"
          aria-labelledby={undefined}
          side={sidebar ? "top" : "bottom"}
          align={sidebar ? "start" : "end"}
          sideOffset={8}
          collisionPadding={8}
          className="z-50 max-h-[var(--radix-dropdown-menu-content-available-height)] w-76 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-xl border bg-popover p-2 text-popover-foreground shadow-lg outline-none"
        >
          <DropdownMenu.Label className="px-2.5 pt-1.5 pb-2 text-sm font-semibold">
            Color palette
          </DropdownMenu.Label>
          <DropdownMenu.RadioGroup
            aria-label="Color palette"
            value={palette}
            onValueChange={choosePalette}
          >
            {palettes.map((option) => (
              <DropdownMenu.RadioItem
                key={option.id}
                value={option.id}
                textValue={option.name}
                className={cn(itemClass, "data-checked:bg-selected")}
                onSelect={(event) => event.preventDefault()}
              >
                <PaletteSwatch palette={option} className="w-24" />
                <span className="flex-1">{option.name}</span>
                <DropdownMenu.ItemIndicator>
                  <Check aria-hidden="true" className="size-4 text-link" />
                </DropdownMenu.ItemIndicator>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
          <DropdownMenu.Separator className="mx-2 my-1 h-px bg-border" />
          <DropdownMenu.CheckboxItem
            checked={glass === "on"}
            onCheckedChange={chooseGlass}
            onSelect={(event) => event.preventDefault()}
            className={cn(itemClass, "justify-between")}
          >
            Frosted glass
            <span
              aria-hidden="true"
              className={cn(
                "inline-flex h-5 w-9 items-center rounded-full p-0.5",
                glass === "on" ? "justify-end bg-primary" : "bg-input",
              )}
            >
              <span
                className={cn(
                  "size-4 rounded-full",
                  glass === "on" ? "bg-primary-foreground" : "bg-background",
                )}
              />
            </span>
          </DropdownMenu.CheckboxItem>
          <p className="hidden px-2.5 pb-2 text-xs text-muted-foreground [@media(prefers-reduced-transparency:reduce)]:block">
            Your system preference keeps surfaces opaque.
          </p>
          <DropdownMenu.Item
            className={cn(itemClass, "mt-1 justify-center bg-muted")}
          >
            Done
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

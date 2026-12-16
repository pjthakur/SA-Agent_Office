import { expect, test } from "playwright/test";

// The sign-in controls share the same settings hook as the authenticated shell.
// This suite needs no credentials or pre-existing company data.
test("appearance choices persist on a narrow screen without leaving sign-in", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "Appearance" });
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-palette", "sapphire");
  const landscape = page.locator(".hq-landscape");
  await expect(landscape).toHaveCount(1);
  await expect(landscape).toHaveCSS("background-image", /pavilion-dusk/);
  await trigger.press("ArrowDown");
  const aurora = page.getByRole("menuitemradio", { name: "Aurora" });
  await expect(aurora.locator("svg rect")).toHaveCount(10);
  for (const [name, value] of [
    ["Aurora", "aurora"],
    ["Sea Glass", "sea"],
    ["Arctic Tide", "arctic"],
    ["Sapphire", "sapphire"],
    ["Sage Mist", "sage"],
    ["Graphite", "graphite"],
    ["Monochrome", "monochrome"],
  ]) {
    const swatch = page.getByRole("menuitemradio", { name });
    await swatch.click();
    await expect(swatch).toBeChecked();
    await expect(html).toHaveAttribute("data-palette", value);
  }
  await page.getByRole("menuitemcheckbox", { name: "Frosted glass" }).click();
  await page.getByRole("menuitem", { name: "Done", exact: true }).click();
  await expect(trigger).toBeFocused();
  await page.getByRole("button", { name: "Switch to light theme" }).click();
  await page.reload();
  await expect(html).toHaveAttribute("data-palette", "monochrome");
  await expect(html).toHaveAttribute("data-glass", "off");
  await expect(html).toHaveAttribute("data-theme", "light");
  await expect(landscape).toHaveCount(1);
  await expect(landscape).toBeHidden();
  await trigger.click();
  await page.getByRole("menuitemcheckbox", { name: "Frosted glass" }).click();
  await page.getByRole("menuitem", { name: "Done", exact: true }).click();
  await expect(landscape).toBeVisible();
  await expect(landscape).toHaveCSS("background-image", /pavilion-day/);
  await expect(landscape).toHaveCSS("filter", "grayscale(1)");
  await trigger.click();
  await aurora.click();
  await page.getByRole("menuitem", { name: "Done", exact: true }).click();
  await page.reload();
  await expect(html).toHaveAttribute("data-palette", "aurora");
  await expect(landscape).toHaveCSS("filter", "none");
  await expect(page.getByLabel("Local access code")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Open headquarters" }),
  ).toBeInViewport();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});

test("forced colors take precedence over frosted glass", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-glass", "on");
  await expect(page.locator(".workspace-atmosphere")).toHaveCSS(
    "display",
    "none",
  );
  await expect(page.locator(".hq-landscape")).toHaveCSS("display", "none");
  await expect(page.locator("section.glass-chrome")).toHaveCSS(
    "backdrop-filter",
    "none",
  );
  await expect(page.getByRole("button", { name: "Appearance" })).toBeVisible();
});

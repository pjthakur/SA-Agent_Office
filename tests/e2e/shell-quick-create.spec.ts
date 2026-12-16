import { test, expect } from "playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page
    .getByLabel("Local access code")
    .fill(
      readFileSync(
        path.resolve(".test-runtime/data/local-access-code"),
        "utf8",
      ).trim(),
    );
  await page.getByRole("button", { name: "Open headquarters" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome back, Priyansh" }),
  ).toBeVisible();
});

test("the glass toolbar has no painted band above it and sits flush when scrolling", async ({
  page,
}) => {
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 660 });
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    const header = page.getByRole("banner").filter({
      has: page.getByRole("button", { name: "Quick create", exact: true }),
    });
    const chrome = header.locator(".glass-chrome");
    await expect.poll(async () => (await chrome.boundingBox())?.y).toBe(8);
    expect(
      await header.evaluate((el) => getComputedStyle(el, "::before").content),
    ).toBe("none");
    await page.evaluate(() =>
      window.scrollTo({ top: 150, behavior: "instant" }),
    );
    await expect.poll(async () => (await chrome.boundingBox())?.y).toBe(0);
    const trigger = header.getByRole("button", {
      name: "Quick create",
      exact: true,
    });
    expect(
      await trigger.evaluate((el) => {
        const rect = el.getBoundingClientRect();
        return el.contains(
          document.elementFromPoint(
            rect.x + rect.width / 2,
            rect.y + rect.height / 2,
          ),
        );
      }),
    ).toBe(true);
  }
});

test("quick access supports six keyboard picks, persists them on reload and cancels reset", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const edit = page.getByRole("button", { name: "Edit shortcuts" });
  const dialog = page.getByRole("dialog", { name: "Edit shortcuts" });
  const input = dialog.getByRole("combobox");
  const save = dialog.getByRole("button", { name: "Save", exact: true });
  await edit.click();
  await expect(input).toBeFocused();
  for (const pageName of ["Task board", "Virtual office"]) {
    await input.fill(pageName);
    await expect(dialog.getByRole("option").first()).toContainText(pageName);
    await input.press("Enter");
    await expect(
      dialog.getByRole("button", { name: `Remove ${pageName} from shortcuts` }),
    ).toBeVisible();
  }
  await expect(save).toBeFocused();
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await save.press("Enter");
  await expect(edit).toBeFocused();
  await page.reload();
  const pins = page.getByRole("navigation", { name: "Quick access" });
  await expect(pins.getByRole("link")).toHaveCount(6);
  await edit.click();
  await dialog.getByRole("button", { name: "Reset" }).click();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(pins.getByRole("link")).toHaveCount(6);
  await pins.getByRole("link", { name: "Shortcut to Task board" }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/tasks");
});

test("quick create opens each existing form after closing the menu without submitting", async ({
  page,
}) => {
  const actions: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().endsWith("/api/action"))
      actions.push(request.postData() ?? "");
  });
  const trigger = page.getByRole("button", {
    name: "Quick create",
    exact: true,
  });
  const menu = page.getByRole("menu", { name: "Quick create actions" });
  for (const label of [
    "Create assignment",
    "New project",
    "Hire employees",
    "New department",
    "Add company knowledge",
  ]) {
    await trigger.click();
    await menu.getByRole("menuitem", { name: label, exact: true }).click();
    await expect(menu).toBeHidden();
    const form = page.getByRole("dialog", { name: label, exact: true });
    await expect(form).toBeVisible();
    await expect(form.locator(":focus")).toHaveCount(1);
    await expect(page).toHaveURL((url) => url.pathname === "/");
    await form.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(trigger).toBeFocused();
  }
  expect(actions).toEqual([]);
});

test("mobile navigation returns focus, stays closed after resizing and respects drafts", async ({
  page,
}) => {
  const phone = { width: 390, height: 844 };
  await page.setViewportSize(phone);
  const toggle = page.getByRole("button", { name: "Open navigation" });
  const drawer = page.getByRole("dialog", { name: "Workspace navigation" });
  await toggle.click();
  await expect(drawer).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(toggle).toBeFocused();
  await toggle.press("Control+b");
  await expect(drawer).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 844 });
  await expect(
    page.getByRole("button", { name: "Collapse sidebar" }),
  ).toBeVisible();
  await page.setViewportSize(phone);
  await expect(toggle).toBeVisible();
  await expect(drawer).toBeHidden();

  await toggle.click();
  await drawer.getByRole("link", { name: "Overview", exact: true }).click();
  await expect(drawer).toBeHidden();
  await expect(page.getByRole("main")).toBeFocused();
  await expect(
    page.getByRole("tooltip", { name: "Open navigation" }),
  ).toHaveCount(0);

  await page.getByRole("button", { name: "Create task", exact: true }).click();
  const draft = page.getByRole("textbox", { name: "Assignment title" });
  await draft.fill("Simulated assignment draft");
  for (const key of ["Control+b", "Control+k"]) {
    await draft.press(key);
    await expect(draft).toBeFocused();
    await expect(draft).toHaveValue("Simulated assignment draft");
    await expect(page.getByRole("dialog")).toHaveCount(1);
  }
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByRole("button", { name: "Search the workspace" }).click();
  const search = page.getByRole("combobox", {
    name: "Search workspace records",
  });
  await search.fill("approvals");
  await expect(
    page.getByRole("option", { name: "Founder approvals" }),
  ).toBeVisible();
  await search.press("Enter");
  await expect(page).toHaveURL(/\/approvals#founder-approvals$/);
  await expect(
    page.getByRole("heading", { name: "Founder approvals" }),
  ).toBeInViewport();
});

test("quick create and search remain reachable at narrow widths and return keyboard focus", async ({
  page,
}) => {
  const trigger = page.getByRole("button", {
    name: "Quick create",
    exact: true,
  });
  const menu = page.getByRole("menu", { name: "Quick create actions" });
  const search = page.getByRole("button", { name: "Search the workspace" });
  const palette = page.getByRole("dialog", {
    name: "Search workspace",
    exact: true,
  });

  for (const [width, height] of [
    [320, 844],
    [368, 844],
    [390, 844],
    [480, 844],
    [640, 844],
    [768, 844],
    [1023, 844],
    [1024, 844],
    [1440, 844],
    [320, 320],
    [390, 360],
  ]) {
    await page.setViewportSize({ width, height });
    if (width === 320 && height === 844) {
      await page.getByRole("button", { name: "Open navigation" }).click();
      const drawer = page.getByRole("dialog", { name: "Workspace navigation" });
      const close = drawer.getByRole("button", { name: "Close navigation" });
      await expect(close).toBeVisible();
      await expect(
        drawer.getByRole("button", { name: "Appearance" }),
      ).toBeVisible();
      // The close target must stay inside the drawer even when the logo is wide.
      await expect
        .poll(async () => {
          const bounds = await drawer.boundingBox();
          const target = await close.boundingBox();
          return (
            !!bounds &&
            !!target &&
            target.x >= bounds.x &&
            target.x + target.width <= bounds.x + bounds.width
          );
        })
        .toBe(true);
      await close.click();
      await expect(drawer).toBeHidden();
    }
    const header = page.locator("header").first();
    let right = 0;
    for (const button of await header.getByRole("button").all()) {
      const bounds = await button.boundingBox();
      if (!bounds) continue;
      expect(bounds.x).toBeGreaterThanOrEqual(right);
      right = bounds.x + bounds.width;
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
      if (width < 1024) {
        expect(bounds.width).toBeGreaterThanOrEqual(44);
        expect(bounds.height).toBeGreaterThanOrEqual(44);
      }
    }
    await trigger.focus();
    await page.keyboard.press("ArrowDown");
    await expect(menu).toBeVisible();
    await expect(menu.getByRole("menuitem")).toHaveCount(5);
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(trigger).toBeFocused();

    await search.click();
    await expect(palette).toBeVisible();
    await expect(
      palette.getByRole("combobox", { name: "Search workspace records" }),
    ).toBeFocused();
    const actions = palette.getByRole("button", {
      name: "Actions",
      exact: true,
    });
    await actions.focus();
    await actions.press("Enter");
    await expect(actions).toHaveAttribute("aria-pressed", "true");
    await expect(palette).toBeVisible();
    const bounds = (await palette.boundingBox())!;
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(height);
    await expect(palette.getByRole("option").first()).toBeInViewport();
    await page.keyboard.press("Escape");
    await expect(palette).toBeHidden();
    await expect(search).toBeFocused();
  }

  await search.click();
  const close = palette.getByRole("button", {
    name: "Close search",
    exact: true,
  });
  await close.focus();
  await close.press("Enter");
  await expect(palette).toBeHidden();
  await expect(search).toBeFocused();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.setViewportSize({ width: 1440, height: 900 });
  const current = page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Overview", exact: true });
  for (const theme of ["light", "dark"]) {
    await page
      .getByRole("button", { name: `Switch to ${theme} theme` })
      .click();
    await page.keyboard.press("Tab");
    await current.focus();
    const focus = await current.evaluate((element) => ({
      visible: element.matches(":focus-visible"),
      ring: getComputedStyle(element)
        .getPropertyValue("--tw-ring-color")
        .trim(),
      expected: getComputedStyle(document.documentElement)
        .getPropertyValue("--sidebar-ring")
        .trim(),
    }));
    expect(focus.visible).toBe(true);
    expect(focus.ring).toBe(focus.expected);
  }

  await page.getByRole("button", { name: "Create task", exact: true }).click();
  const assignment = page.getByRole("dialog", { name: "Create assignment" });
  await assignment
    .getByLabel("Assignment title")
    .fill("Unsaved navigation fixture");
  await page.keyboard.press("Control+k");
  await expect(palette).toBeHidden();
  await expect(assignment.getByLabel("Assignment title")).toHaveValue(
    "Unsaved navigation fixture",
  );
});

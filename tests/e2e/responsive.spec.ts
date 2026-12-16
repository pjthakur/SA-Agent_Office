import { expect, test, type Locator, type Page } from "playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";

// The Playwright config starts an isolated .test-runtime server. These checks
// never use the founder's ordinary data directory or enable Claude execution.
const widths = [320, 390, 768, 1024, 1440, 3440];

async function signIn(page: Page) {
  await page.goto("/");
  await page
    .getByLabel("Local access code")
    .fill(
      readFileSync(
        path.resolve(".test-runtime/data/local-access-code"),
        "utf8",
      ).trim(),
    );
  await page
    .getByRole("button", { name: "Open headquarters", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "Welcome back, Priyansh",
      exact: true,
    }),
  ).toBeVisible();
}

async function noPageOverflow(page: Page) {
  const dimensions = await page.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
  }));
  expect(dimensions.document, JSON.stringify(dimensions)).toBeLessThanOrEqual(
    dimensions.viewport + 1,
  );
  expect(dimensions.body, JSON.stringify(dimensions)).toBeLessThanOrEqual(
    dimensions.viewport + 1,
  );
}

async function inViewport(page: Page, locator: Locator, minimumHeight = 0) {
  await expect(locator).toBeVisible();
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  const width = page.viewportSize()!.width;
  expect(box!.x, "Control extends past the left edge").toBeGreaterThanOrEqual(
    -1,
  );
  expect(
    box!.x + box!.width,
    "Control extends past the right edge",
  ).toBeLessThanOrEqual(width + 1);
  expect(box!.width, "Rendered target is too narrow").toBeGreaterThanOrEqual(
    minimumHeight - 0.5,
  );
  expect(box!.height, "Rendered target is too short").toBeGreaterThanOrEqual(
    minimumHeight - 0.5,
  );
}

async function navigate(
  page: Page,
  label: string,
  destination: string,
  mobile: boolean,
) {
  const toggle = page.getByRole("button", {
    name: "Open navigation",
    exact: true,
  });
  const drawer = await toggle.isVisible();
  if (drawer) {
    await inViewport(page, toggle, 44);
    await toggle.click();
  }
  const link = page
    .getByRole("navigation", { name: "Main navigation", exact: true })
    .getByRole("link", { name: label, exact: false });
  await inViewport(page, link, mobile ? 44 : 0);
  await link.click();
  await expect(page).toHaveURL(new RegExp(`${destination}$`));
  // The frame stays mounted, so the drawer slides away over the new page.
  if (drawer) await expect(link).toHaveCount(0);
}

for (const width of widths) {
  test.describe(`responsive layout at ${width}px`, () => {
    const narrow = width <= 768;
    test.use({
      viewport: { width, height: width >= 1440 ? 1100 : 900 },
      hasTouch: narrow,
    });
    test.beforeEach(async ({ page }) => {
      await signIn(page);
    });

    test("navigation stays reachable and pages contain their content", async ({
      page,
    }) => {
      await noPageOverflow(page);
      await navigate(page, "Workforce", "/employees", narrow);
      await expect(
        page.getByRole("heading", {
          name: "Workforce",
          exact: true,
        }),
      ).toBeVisible();
      await noPageOverflow(page);
      await inViewport(
        page,
        page.getByRole("button", { name: "Hire employees", exact: true }),
        narrow ? 44 : 0,
      );
      await navigate(page, "Workflow studio", "/workflows", narrow);
      await expect(
        page.getByRole("button", {
          name: /Open Production.*review.*audit in workflow studio/i,
        }),
      ).toBeVisible();
      await noPageOverflow(page);
      await navigate(page, "COO executive portal", "/coo", narrow);
      await expect(
        page.getByRole("heading", {
          name: "Kuchu Puchu, your COO.",
          exact: true,
        }),
      ).toBeVisible();
      await noPageOverflow(page);
    });

    test("workforce rows and employee details remain readable and actionable", async ({
      page,
    }) => {
      await page.goto("/employees");
      const search = page.getByRole("textbox", {
        name: "Search employees",
        exact: true,
      });
      await expect(search).toBeVisible();
      await search.fill("Aarav Mehta");
      const row = page
        .locator('[data-slot="employee-row"]')
        .filter({ hasText: "Aarav Mehta" });
      await expect(row).toHaveCount(1);
      await inViewport(page, row, 44);
      await expect(
        row.getByText("Head of Operations", { exact: true }),
      ).toBeVisible();
      const layout = await row.evaluate((element) => {
        const outer = element.getBoundingClientRect();
        return [
          ...element.querySelectorAll(
            '[data-slot="person"], [data-slot="person"] > span, [data-slot="person"] small, [data-slot="badge"]',
          ),
        ].map((child) => {
          const box = child.getBoundingClientRect();
          return {
            text: child.textContent,
            left: box.left - outer.left,
            right: box.right - outer.right,
            clipped: child.scrollWidth > child.clientWidth + 1,
          };
        });
      });
      for (const item of layout) {
        expect(item.left, JSON.stringify(item)).toBeGreaterThanOrEqual(-1);
        expect(item.right, JSON.stringify(item)).toBeLessThanOrEqual(1);
        expect(item.clipped, JSON.stringify(item)).toBe(false);
      }
      await noPageOverflow(page);
      await row.click();
      await expect(
        page.getByRole("heading", { name: "Aarav Mehta", exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", {
          name: "Role & responsibilities",
          exact: true,
        }),
      ).toBeVisible();
      await inViewport(
        page,
        page.getByRole("button", { name: "Edit configuration", exact: true }),
        narrow ? 44 : 0,
      );
      await inViewport(
        page,
        page.getByRole("button", { name: "Assign work", exact: true }),
        narrow ? 44 : 0,
      );
      await page
        .getByRole("tab", { name: "Instructions", exact: true })
        .click();
      await expect(page.locator("pre")).toContainText("Head of Operations");
      await noPageOverflow(page);
    });

    test("workflow arrows connect real ports and the graph stays inside its panel", async ({
      page,
    }) => {
      await page.goto("/workflows");
      await page
        .getByRole("button", {
          name: /Open Production.*review.*audit in workflow studio/i,
        })
        .click();
      const studio = page.getByRole("region", {
        name: "Workflow Studio",
        exact: true,
      });
      await expect(studio).toBeVisible();
      const graph = page.getByTestId("workflow-viewport");
      await inViewport(page, graph);
      const fit = studio.getByRole("button", { name: "Fit", exact: true });
      await fit.click();
      const arrows = page
        .getByLabel("Workflow connections", { exact: true })
        .locator("path[marker-end]");
      expect(await arrows.count()).toBeGreaterThan(0);
      const geometry = await arrows.evaluateAll((elements) =>
        elements.map((element) => {
          const edge = element as SVGPathElement;
          const matrix = edge.getScreenCTM();
          const source = edge.dataset.source;
          const target = edge.dataset.target;
          const output = document.querySelector(
            `[data-testid="workflow-output-${source}"]`,
          );
          const input = document.querySelector(
            `[data-testid="workflow-input-${target}"]`,
          );
          if (!matrix || !output || !input)
            return { source, target, missing: true };
          const from = output.getBoundingClientRect(),
            to = input.getBoundingClientRect();
          const total = edge.getTotalLength();
          const start = edge.getPointAtLength(0).matrixTransform(matrix);
          const end = edge.getPointAtLength(total).matrixTransform(matrix);
          const scale = Math.hypot(matrix.a, matrix.b);
          const nodes = [
            ...document.querySelectorAll('[data-testid^="workflow-node-"]'),
          ].map((node) => ({
            id: node.getAttribute("data-testid"),
            box: node.getBoundingClientRect(),
          }));
          const crossings = new Set<string>();
          for (let sample = 1; sample < 100; sample++) {
            const point = edge
              .getPointAtLength((total * sample) / 100)
              .matrixTransform(matrix);
            for (const node of nodes) {
              if (
                point.x > node.box.left + 2 &&
                point.x < node.box.right - 2 &&
                point.y > node.box.top + 2 &&
                point.y < node.box.bottom - 2
              )
                crossings.add(node.id!);
            }
          }
          const markerRef = edge.getAttribute("marker-end") || "";
          const markerId = markerRef.match(/#([^)'"\s]+)/)?.[1];
          return {
            source,
            target,
            missing: false,
            length: total,
            scale,
            startY: start.y - (from.top + from.height / 2),
            endY: end.y - (to.top + to.height / 2),
            startGap: start.x - (from.left + from.width / 2),
            endGap: to.left + to.width / 2 - end.x,
            markerExists: Boolean(
              markerId && document.getElementById(markerId),
            ),
            crossings: [...crossings],
          };
        }),
      );
      for (const edge of geometry) {
        expect(edge.missing, JSON.stringify(edge)).toBe(false);
        if (edge.missing) continue;
        expect(edge.length).toBeGreaterThan(1);
        expect(edge.markerExists).toBe(true);
        expect(Math.abs(edge.startY!)).toBeLessThanOrEqual(2);
        expect(Math.abs(edge.endY!)).toBeLessThanOrEqual(2);
        // The editor deliberately leaves a seven-world-pixel arrow clearance.
        expect(Math.abs(edge.startGap! - 7 * edge.scale!)).toBeLessThanOrEqual(
          2,
        );
        expect(Math.abs(edge.endGap! - 7 * edge.scale!)).toBeLessThanOrEqual(2);
        expect(edge.crossings, JSON.stringify(edge)).toEqual([]);
      }
      const scrolling = await graph.evaluate((element) => ({
        overflowX: getComputedStyle(element).overflowX,
        clientWidth: element.clientWidth,
        scrollWidth: element.scrollWidth,
      }));
      expect(["auto", "scroll", "hidden", "clip"]).toContain(
        scrolling.overflowX,
      );
      expect(scrolling.clientWidth).toBeGreaterThan(0);
      await noPageOverflow(page);
    });

    test("office canvas remains inside the viewport with usable controls", async ({
      page,
    }) => {
      await page.goto("/office");
      await expect(
        page.getByRole("heading", {
          name: "Virtual office",
          exact: true,
        }),
      ).toBeVisible();
      const canvas = page.locator("canvas");
      await expect(canvas).toHaveCount(1);
      await inViewport(page, canvas);
      const box = await canvas.boundingBox();
      expect(box!.width).toBeGreaterThan(Math.min(width / 2, 200));
      expect(box!.height).toBeGreaterThan(150);
      const zoomIn = page.getByRole("button", { name: "Zoom in", exact: true });
      await expect(zoomIn).toBeEnabled();
      for (const label of ["Zoom out", "Zoom in", "Fit office in view"]) {
        await inViewport(
          page,
          page.getByRole("button", { name: label, exact: true }),
          narrow ? 44 : 0,
        );
      }
      const zoomValue = page.getByLabel(/^Office zoom \d+ percent$/);
      const previousZoom = await zoomValue.innerText();
      await zoomIn.click();
      await expect(zoomValue).not.toHaveText(previousZoom);
      await page
        .getByRole("button", { name: "Fit office in view", exact: true })
        .click();
      await noPageOverflow(page);
    });
  });
}

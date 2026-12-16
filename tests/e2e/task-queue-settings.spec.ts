import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "playwright/test";
import type { Snapshot } from "../../src/lib/contracts";

test("a held assignment can be prioritised, queued and held on desktop and mobile", async ({
  page,
  baseURL,
}) => {
  const origin = new URL(baseURL!).origin;
  async function change(type: string, payload: unknown) {
    const response = await page.request.post("/api/action", {
      headers: { Origin: origin },
      data: { type, payload },
    });
    expect(response.ok(), await response.text()).toBe(true);
  }
  await change(
    "login",
    readFileSync(
      path.resolve(".test-runtime/data/local-access-code"),
      "utf8",
    ).trim(),
  );
  const snapshot = async (): Promise<Snapshot> =>
    (await page.request.get("/api/state?view=workspace")).json();
  const original = (await snapshot()).settings.paused;
  const title = `Queue control fixture ${Date.now()}`;
  await change("settings.update", { paused: true });
  try {
    await page.goto("/tasks");
    await page
      .getByRole("button", { name: "Create assignment", exact: true })
      .click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Assignment title").fill(title);
    await dialog
      .getByLabel("Instructions")
      .fill("Write a simulated summary to test founder queue settings.");
    await dialog
      .getByLabel("Acceptance criteria")
      .fill("Include one summary paragraph.");
    await dialog
      .getByRole("combobox", { name: "Queue priority" })
      .selectOption("8");
    await dialog
      .getByRole("combobox", { name: "Queue timing" })
      .selectOption("hold");
    await dialog
      .getByRole("button", { name: "Create assignment", exact: true })
      .click();
    await expect(dialog).toBeHidden();
    const card = page.getByRole("article").filter({ hasText: title });
    await expect(card).toContainText("Held");
    await expect(card).toContainText("Priority: Low (8)");
    await card.getByRole("link", { name: title }).click();
    const controls = dialog.getByRole("region", { name: "Queue settings" });
    await controls
      .getByRole("combobox", { name: "Queue priority" })
      .selectOption("0");
    await controls.getByRole("button", { name: "Save priority" }).click();
    await expect(
      controls.getByRole("button", { name: "Save priority" }),
    ).toHaveCount(0);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await expect(controls.getByRole("combobox")).toHaveValue("0");
    await controls.getByRole("button", { name: "Queue now" }).click();
    await expect(
      controls.getByRole("button", { name: "Hold assignment" }),
    ).toBeVisible();
    await controls.getByRole("button", { name: "Hold assignment" }).click();
    await expect(
      controls.getByRole("button", { name: "Queue now" }),
    ).toBeVisible();
    const task = (await snapshot()).tasks.find((item) => item.title === title)!;
    expect(task).toMatchObject({ status: "held", priority: 0, attempts: 0 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  } finally {
    await change("settings.update", { paused: original });
  }
});

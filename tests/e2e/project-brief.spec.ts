import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "playwright/test";
import type { Project, Snapshot } from "../../src/lib/contracts";

const SECTIONS = [
  ["alex", "Targeted retry decision tree"],
  ["priya", "Timeline and evidence"],
  ["neha", "Future-run retry gate"],
  ["james", "Next-run measurable checks"],
  ["sofia", "Stop and approval gates"],
];

test("a project brief is corrected on the assignment map, then run as a simulation", async ({
  page,
  baseURL,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  async function act<T>(type: string, payload: unknown): Promise<T> {
    const response = await page.request.post("/api/action", {
      headers: { Origin: new URL(baseURL!).origin },
      data: { type, payload },
    });
    const body = await response.json();
    expect(response.ok(), body.error).toBe(true);
    return body.result as T;
  }
  const state = async () =>
    (await (await page.request.get("/api/state")).json()) as Snapshot;
  await act(
    "login",
    readFileSync(
      path.resolve(".test-runtime/data/local-access-code"),
      "utf8",
    ).trim(),
  );
  const project = await act<Project>("project.create", {
    name: "Brief browser fixture",
    objective: "Simulated reliability review.",
  });
  const plain = await act<Project>("project.create", {
    name: "No brief fixture",
    objective: "Runs as before.",
  });

  await page.goto(`/projects/${project.id}`);
  const panel = page.getByRole("region", {
    name: "Project brief",
    exact: true,
  });
  const dialog = page.getByRole("dialog");
  await panel.getByRole("button", { name: "Add brief" }).click();
  await dialog.getByLabel("Goal").fill("Explain one failed run.");
  await dialog
    .getByLabel("Allowed input and evidence")
    .fill("The supplied run record.");
  await dialog.getByLabel("Deliverable").fill("Five short sections.");
  await dialog
    .getByLabel("Pass criteria")
    .fill("Every claim cites the record.");
  for (const [index, [owner, title]] of SECTIONS.entries()) {
    await dialog.getByRole("button", { name: "Add section" }).click();
    const section = dialog.getByRole("group", { name: `Section ${index + 1}` });
    await section.getByLabel("Title").fill(title);
    await section.getByLabel("Scope").fill(`Only ${title}.`);
    // The last owner repeats the first, which must be caught before a run.
    await section
      .getByLabel("Owner")
      .selectOption(index === 4 ? SECTIONS[0][0] : owner);
    await section.getByLabel("Maximum words").fill("120");
    await section.getByLabel("Required headings").fill(title);
  }
  await expect(
    dialog.getByRole("group", { name: "Section 1" }).getByLabel("Section ID"),
  ).toHaveValue("targeted-retry-decision-tree");
  await expect(
    dialog.getByText(/Give each section its own owner/),
  ).toBeVisible();
  await page.screenshot({
    path: "test-results/brief-editor.png",
    fullPage: true,
  });
  await dialog.getByRole("button", { name: "Save brief" }).click();
  await expect(dialog).toBeHidden();
  await expect(panel.getByText("Incomplete, version 1")).toBeVisible();

  const studio = page.getByRole("region", { name: "Workflow Studio" });
  const map = page.getByRole("region", { name: "Assignment map" });
  const openMap = async (id: string) => {
    await page.goto("/workflows");
    await page
      .getByRole("button", { name: /^Open .* in workflow studio$/ })
      .first()
      .click();
    await studio.getByLabel("Project for this run").selectOption(id);
  };
  const simulate = page.getByRole("button", { name: "Run simulation" });
  await page.goto("/workflows");
  await expect(page.getByText("Lead research, verify, draft")).toBeVisible();
  await openMap(plain.id);
  await expect(map).toBeHidden();
  await expect(simulate).toBeEnabled();
  await openMap(project.id);
  await expect(map.getByText(/Give each section its own owner/)).toBeVisible();
  await expect(simulate).toBeDisabled();
  await map.scrollIntoViewIfNeeded();
  await page.screenshot({ path: "test-results/map-blocked.png" });
  // The server refuses it too, whatever the page shows.
  const before = (await state()).runs.length;
  const refused = await page.request.post("/api/action", {
    headers: { Origin: new URL(baseURL!).origin },
    data: {
      type: "workflow.start",
      payload: {
        id: "quality-pipeline",
        simulated: true,
        projectId: project.id,
        expectedBriefVersion: 1,
      },
    },
  });
  expect(refused.ok()).toBe(false);
  expect((await refused.json()).error).toMatch(
    /Give each section its own owner/,
  );
  expect((await state()).runs).toHaveLength(before);

  await map.getByRole("link", { name: "Edit brief" }).click();
  await panel.getByRole("button", { name: "Edit brief" }).click();
  await dialog
    .getByRole("group", { name: "Section 5" })
    .getByLabel("Owner")
    .selectOption(SECTIONS[4][0]);
  await dialog.getByRole("button", { name: "Save brief" }).click();
  await expect(panel.getByText("Complete, version 2")).toBeVisible();
  await page.screenshot({
    path: "test-results/brief-panel.png",
    fullPage: true,
  });

  await openMap(project.id);
  const rows = map.getByRole("row");
  await expect(rows).toHaveCount(6);
  await expect(rows.nth(5)).toContainText("Sofia Reyes");
  await expect(rows.nth(5)).toContainText("At most 120 words");
  await map.scrollIntoViewIfNeeded();
  await page.screenshot({ path: "test-results/map-ready.png" });
  await simulate.click();
  await expect(studio.getByText(/Simulation queued/)).toBeVisible();

  await expect
    .poll(
      async () =>
        (await state()).runs.find((r) => r.projectId === project.id)?.status,
      { timeout: 30000 },
    )
    .toBe("awaiting_approval");
  const done = await state();
  const run = done.runs.find((r) => r.projectId === project.id)!;
  expect(run.brief?.version).toBe(2);
  const produced = done.tasks.filter(
    (t) => t.runId === run.id && t.stage === "production",
  );
  expect(produced.map((t) => t.title).sort()).toEqual(
    SECTIONS.map(([, title]) => title).sort(),
  );
  await page.goto("/workflows");
  const card = page
    .getByRole("article")
    .filter({ hasText: "Project brief, version 2" });
  await card.getByText(/stages complete/).click();
  await expect(card.getByText("Project brief, version 2")).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await openMap(project.id);
  await map.scrollIntoViewIfNeeded();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({ path: "test-results/map-mobile.png" });
  await page.goto(`/projects/${project.id}`);
  await panel.getByRole("button", { name: "Edit brief" }).click();
  await page.screenshot({ path: "test-results/editor-mobile.png" });
  expect(errors).toEqual([]);
});

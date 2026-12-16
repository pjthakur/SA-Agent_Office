import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "playwright/test";
import type {
  Project,
  Snapshot,
  Workflow,
  WorkflowRun,
} from "../../src/lib/contracts";

test("workflow defaults round-trip through JSON and stay attached to the correct project and run version", async ({
  page,
  baseURL,
}) => {
  const origin = new URL(baseURL!).origin;
  async function perform<T>(type: string, payload: unknown): Promise<T> {
    const response = await page.request.post("/api/action", {
      headers: { Origin: origin },
      data: { type, payload },
    });
    const body = await response.json();
    expect(response.ok(), body.error).toBe(true);
    return body.result as T;
  }
  await perform(
    "login",
    readFileSync(
      path.resolve(".test-runtime/data/local-access-code"),
      "utf8",
    ).trim(),
  );
  const workspace = async (): Promise<Snapshot> =>
    (await page.request.get("/api/state?view=workspace")).json();
  const project = await perform<Project>("project.create", {
    name: "Workflow settings fixture",
    objective: "Verify a simulated project run.",
  });
  const sample = (await workspace()).workflows.find(
    (workflow) => workflow.id === "quality-pipeline",
  )!;
  const nodes = (["start", "assignment", "end"] as const).map((type) => {
    const node = sample.nodes.find((candidate) => candidate.type === type)!;
    return {
      ...node,
      config: {
        ...node.config,
        count: 1,
        employeeIds: node.config.employeeIds.slice(0, 1),
      },
    };
  });
  const workflow = await perform<Workflow>("workflow.save", {
    name: "Settings verification " + project.id.slice(-6),
    nodes,
    edges: nodes.slice(1).map((node, i) => ({
      id: "link-" + i,
      source: nodes[i].id,
      target: node.id,
    })),
  });
  await page.goto("/workflows");
  await page
    .getByRole("button", { name: `Open ${workflow.name} in workflow studio` })
    .click();
  const studio = page.getByRole("region", { name: "Workflow Studio" });
  await studio
    .locator("summary")
    .filter({ hasText: "Workflow settings" })
    .click();
  const priority = studio.getByRole("combobox", {
    name: /Assignment priority/,
  });
  const cap = studio.getByRole("combobox", {
    name: /Parallel assignments per run/,
  });
  await expect(priority).toHaveValue("2");
  await expect(cap).toHaveValue("");
  await expect(cap.getByRole("option")).toHaveText([
    "Follow available capacity",
    "1 at once",
    "2 at once",
  ]);
  await priority.selectOption("8");
  await cap.selectOption("1");
  await studio.getByRole("button", { name: "Undo workflow change" }).click();
  await expect(cap).toHaveValue("");
  await studio.getByRole("button", { name: "Redo workflow change" }).click();
  await expect(cap).toHaveValue("1");
  await studio.getByRole("button", { name: "Save workflow" }).click();
  await expect(studio.getByText("Version 2, saved")).toBeVisible();

  const download = page.waitForEvent("download");
  await studio.getByRole("button", { name: "Export", exact: true }).click();
  const exported = JSON.parse(
    readFileSync((await (await download).path())!, "utf8"),
  );
  expect(exported.settings).toEqual({ priority: 8, maxConcurrent: 1 });
  await studio.getByRole("button", { name: "Import", exact: true }).click();
  const paste = studio.getByPlaceholder("Paste the exported workflow JSON…");
  await paste.fill(JSON.stringify({ ...exported, settings: { priority: 11 } }));
  await studio.getByRole("button", { name: "Import draft" }).click();
  await expect(studio.getByRole("alert")).toContainText(
    "priority from 0 to 10",
  );
  await expect(priority).toHaveValue("8");
  await paste.fill(
    JSON.stringify({
      ...exported,
      settings: { priority: 0, maxConcurrent: 1 },
    }),
  );
  await studio.getByRole("button", { name: "Import draft" }).click();
  await expect(priority).toHaveValue("0");
  await expect(
    studio.getByText(
      "Saves this draft before starting. Priority 0, 1 at once",
    ),
  ).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await studio
    .getByRole("combobox", { name: "Project for this run" })
    .selectOption(project.id);
  const starting = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/action") &&
      response.request().postDataJSON()?.type === "workflow.start",
  );
  await studio
    .getByRole("button", { name: "Run simulation", exact: true })
    .click();
  const response = await starting;
  expect(response.ok()).toBe(true);
  const { result: run } = (await response.json()) as { result: WorkflowRun };
  expect(run.projectId).toBe(project.id);
  expect(run.workflowVersion).toBe(3);
  expect(run.snapshot.settings).toEqual({ priority: 0, maxConcurrent: 1 });
  await expect
    .poll(async () => {
      const task = (await workspace()).tasks.find(
        (item) => item.runId === run.id,
      );
      return task && [task.priority, task.projectId, task.simulated];
    })
    .toEqual([0, project.id, true]);
  await priority.selectOption("10");
  await cap.selectOption("");
  await studio.getByRole("button", { name: "Save workflow" }).click();
  await expect(studio.getByText("Version 4, saved")).toBeVisible();
  await page
    .getByRole("button", { name: "All workflows", exact: true })
    .click();
  const runCard = page
    .getByRole("article")
    .filter({ hasText: workflow.name });
  await runCard.locator("summary").click();
  const recorded = runCard.getByLabel("Recorded run settings");
  await expect(recorded.getByText("Urgent (0)")).toBeVisible();
  await expect(recorded.getByText("1 at once")).toBeVisible();
  await expect(
    recorded.getByRole("link", { name: project.name }),
  ).toHaveAttribute("href", `/projects/${project.id}`);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  // Older exports omit workflow defaults. Importing one clears the previous draft settings.
  await page
    .getByRole("button", { name: `Open ${workflow.name} in workflow studio` })
    .click();
  await studio
    .locator("summary")
    .filter({ hasText: "Workflow settings" })
    .click();
  await expect(
    studio.getByRole("combobox", { name: "Project for this run" }),
  ).toHaveValue("");
  await studio.getByRole("button", { name: "Import", exact: true }).click();
  const legacy = { ...exported };
  delete legacy.settings;
  await paste.fill(JSON.stringify(legacy));
  await studio.getByRole("button", { name: "Import draft" }).click();
  await expect(priority).toHaveValue("2");
  await expect(cap).toHaveValue("");
  await studio.getByRole("button", { name: "Save workflow" }).click();
  await expect(studio.getByText("Version 5, saved")).toBeVisible();
  await priority.selectOption("4");
  const stored = (await workspace()).workflows.find(
    (item) => item.id === workflow.id,
  )!;
  expect(stored.settings).toEqual({});
  await perform("workflow.save", {
    ...stored,
    settings: { priority: 5, maxConcurrent: 2 },
  });
  await studio.getByRole("button", { name: "Save workflow" }).click();
  await expect(studio.getByRole("alert")).toContainText(
    "Reopen the latest version",
  );
  expect(
    (await workspace()).workflows.find((item) => item.id === workflow.id)
      ?.settings,
  ).toEqual({ priority: 5, maxConcurrent: 2 });
});

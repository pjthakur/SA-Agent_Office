import { test, expect } from "playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Snapshot, WorkflowRun } from "../../src/lib/contracts";
import { plainTitle } from "../../src/lib/run-archive";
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
test("founder can provision, promote and inspect instructions", async ({
  page,
}) => {
  const name = `Riya Kapoor ${Date.now()}`;
  await page
    .getByRole("link", { name: "Workforce", exact: false })
    .first()
    .click();
  await page.getByRole("button", { name: "Hire employees" }).click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByLabel("Approved role template")
    .selectOption({ label: "AI Evaluation Specialist" });
  await dialog.getByLabel("Employee name").fill(name);
  await dialog.getByRole("button", { name: "Approve & provision" }).click();
  await expect(dialog).not.toBeVisible();
  await page.getByRole("link", { name, exact: true }).click();
  await page.getByRole("button", { name: "Edit configuration" }).click();
  await dialog
    .getByLabel("Designation", { exact: true })
    .fill("Senior Quality Reviewer");
  await dialog.getByRole("button", { name: "Approve configuration" }).click();
  await expect(
    page.getByText("Senior Quality Reviewer", { exact: true }).first(),
  ).toBeVisible();
  await page.getByRole("tab", { name: "Instructions", exact: true }).click();
  await expect(page.locator("pre")).toContainText("Senior Quality Reviewer");
});
test("seeded five-three-two simulation reaches a founder gate", async ({
  page,
}) => {
  await page
    .getByRole("link", { name: "Workflow studio", exact: true })
    .click();
  await page
    .getByRole("button", {
      name: /Open Production.*review.*audit in workflow studio/i,
    })
    .click();
  const started = page.waitForResponse((response) => {
    if (
      !response.url().endsWith("/api/action") ||
      response.request().method() !== "POST"
    )
      return false;
    try {
      return response.request().postDataJSON()?.type === "workflow.start";
    } catch {
      return false;
    }
  });
  await page
    .getByRole("button", { name: "Run simulation", exact: true })
    .click();
  const startResponse = await started;
  expect(startResponse.ok()).toBe(true);
  const { result: run } = (await startResponse.json()) as {
    result: WorkflowRun;
  };
  expect(run.simulated).toBe(true);
  await expect(page.getByText(/Simulation queued/)).toBeVisible();
  await page
    .getByRole("link", { name: "Quality center", exact: false })
    .first()
    .click();
  let state: Snapshot | undefined;
  await expect
    .poll(
      async () => {
        const response = await page.request.get("/api/state?view=workspace");
        expect(response.ok()).toBe(true);
        state = (await response.json()) as Snapshot;
        return state.approvals.some(
          (approval) =>
            approval.runId === run.id && approval.status === "pending",
        );
      },
      { timeout: 45000 },
    )
    .toBe(true);
  const approval = state!.approvals.find(
    (item) => item.runId === run.id && item.status === "pending",
  )!;
  expect(approval.artifactIds).toHaveLength(5);
  const card = page.locator('[data-slot="approval"]').filter({
    has: page.locator(`a[href^="/api/artifacts/${approval.artifactIds[0]}?"]`),
  });
  await expect(card).toHaveCount(1);
  await expect(
    card.getByText("Simulated workflow, not genuine business output"),
  ).toBeVisible();
  await card.getByRole("button", { name: "Approve", exact: true }).click();
  await page.getByRole("link", { name: "Deliverables", exact: true }).click();
  for (const artifactId of approval.artifactIds) {
    await expect(
      page.locator('[data-slot="deliverable-row"]').filter({
        has: page.locator(`a[href^="/api/artifacts/${artifactId}?"]`),
      }),
    ).toHaveCount(1);
  }
  const file = state!.artifacts.find(
    (item) => item.id === approval.artifactIds[0],
  )!;
  await page
    .locator(
      `[data-slot="deliverable-row"] a[href^="/deliverables/${file.id}?"]`,
    )
    .click();
  await expect(
    page.getByRole("heading", { name: plainTitle(file.title), exact: true }),
  ).toBeVisible();
  await expect(page.locator("pre.document-preview")).toContainText(/simulat/i);
  await expect(
    page.getByRole("heading", { name: "Reviews for v1" }),
  ).toBeVisible();
  await page
    .getByRole("link", {
      name: plainTitle(
        state!.tasks.find((item) => item.id === file.taskId)!.title,
      ),
      exact: true,
    })
    .click();
  await expect(
    page.getByRole("dialog").getByRole("heading", { name: "Saved outputs" }),
  ).toBeVisible();
});
test("office and settings render at desktop, ultrawide and mobile sizes", async ({
  page,
}) => {
  for (const [width, height] of [
    [1440, 900],
    [1920, 1080],
    [2560, 1440],
    [3440, 1440],
    [5120, 1440],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto("/office");
    await expect(
      page.getByRole("heading", {
        name: "Virtual office",
      }),
    ).toBeVisible();
    await expect(page.locator("canvas")).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2,
    );
    expect(overflow).toBe(false);
    await page.screenshot({
      path: `test-results/office-${width}.png`,
      fullPage: true,
    });
  }
  await page.goto("/settings");
  await page.getByRole("button", { name: "Daylight", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.reload();
  await expect(page.getByRole("button", { name: "Daylight" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("selecting a teammate focuses their desk and opens the matching profile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/office");
  await expect(
    page.getByRole("button", { name: "Zoom in", exact: true }),
  ).toBeEnabled();
  const team = page.getByTestId("office-roster");
  await team
    .getByRole("textbox", { name: "Search office team" })
    .fill("market intelligence");
  await team.getByRole("button", { name: "Focus on Maya Shah" }).click();
  await expect(
    team.getByRole("region", { name: "Selected colleague" }),
  ).toContainText("Market Intelligence Analyst");
  await team.getByRole("button", { name: "Show Maya Shah on floor" }).click();
  await expect
    .poll(async () =>
      Number.parseInt(await page.getByLabel(/^Office zoom /).innerText(), 10),
    )
    .toBeGreaterThan(100);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect
    .poll(async () =>
      Number.parseInt(await page.getByLabel(/^Office zoom /).innerText(), 10),
    )
    .toBeGreaterThan(100);
  await page.getByRole("button", { name: "Switch to evening" }).click();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Switch to daylight" }),
  ).toBeVisible();
  await team.getByRole("button", { name: "Focus on Maya Shah" }).click();
  await team
    .getByRole("button", { name: "Open profile for Maya Shah" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Maya Shah", exact: true }),
  ).toBeVisible();
});

test("desktop rail, mobile drawer and workspace search preserve their destinations", async ({
  page,
}) => {
  const sidebar = page.getByLabel("Workspace navigation", { exact: true });
  const mainNav = page.getByRole("navigation", { name: "Main navigation" });
  const originalWidth = (await sidebar.boundingBox())!.width;
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await expect(sidebar).toHaveCSS("width", "70px");
  expect(originalWidth).toBeGreaterThan(70);
  await mainNav.getByRole("link", { name: "Virtual office" }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/office");
  await page.reload();
  await expect(sidebar).toHaveCSS("width", "70px");
  await page.getByRole("button", { name: "Search the workspace" }).click();
  const search = page.getByRole("combobox", {
    name: "Search workspace records",
  });
  await search.fill("Company settings");
  await search.press("Enter");
  await expect(page).toHaveURL(/\/settings$/);
  await page.getByRole("button", { name: "Open approvals" }).click();
  await expect(
    mainNav.getByRole("link", { name: "Quality center" }),
  ).toHaveAttribute("aria-current", "page");
  await expect(page.locator("#founder-approvals")).toBeInViewport();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Open navigation" }).click();
  const board = mainNav.getByRole("link", { name: "Task board" });
  await expect(board.getByText("Task board")).toBeVisible();
  await board.click();
  await expect(
    page.getByRole("heading", { name: "Task board", exact: true }),
  ).toBeVisible();
  await expect(sidebar).toBeHidden();
  await page.getByLabel("Filter assignments by status").selectOption("blocked");
  await expect(page).toHaveURL(/status=blocked/);
  await page.reload();
  await expect(page.getByLabel("Filter assignments by status")).toHaveValue(
    "blocked",
  );
  await page.getByRole("button", { name: "Clear filter" }).click();
  await expect(page.getByLabel("Filter assignments by status")).toHaveValue("");
});

test("assignment forms retain the employee or project that opened them", async ({
  page,
}) => {
  await page.goto("/employees/aarav");
  await page.getByRole("button", { name: "Assign work" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Assign to")).toHaveValue("aarav");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await page.goto("/projects");
  await page.getByRole("button", { name: "New project", exact: true }).click();
  const name = `Assignment context fixture ${Date.now()}`;
  await dialog.getByLabel("Project name").fill(name);
  await dialog
    .getByLabel("Business objective")
    .fill("Verify project selection in an isolated test workspace.");
  await dialog.getByRole("button", { name: "Create", exact: true }).click();
  const card = page
    .locator('[data-slot="project-row"]')
    .filter({ has: page.getByRole("heading", { name }) });
  await card.getByRole("button", { name: "Create assignment" }).click();
  await expect(
    dialog
      .getByRole("combobox", { name: "Project", exact: true })
      .getByRole("option", { name, selected: true }),
  ).toHaveCount(1);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await card.getByRole("link", { name: "Open project" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name, exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Create assignment", exact: true })
    .click();
  await expect(
    dialog
      .getByRole("combobox", { name: "Project", exact: true })
      .getByRole("option", { name, selected: true }),
  ).toHaveCount(1);
});

test("workspace actions open the right form and preserve an open draft", async ({
  page,
}) => {
  const palette = page.getByRole("dialog", {
    name: "Search workspace",
    exact: true,
  });
  const input = page.getByRole("combobox", {
    name: "Search workspace records",
  });
  await page.goto("/employees/aarav");
  await page.getByRole("button", { name: "Search the workspace" }).click();
  await palette.getByRole("button", { name: "Actions", exact: true }).click();
  await expect(input).toBeFocused();
  await input.fill("new task");
  await input.press("Enter");
  await expect(palette).toBeHidden();
  const assignment = page.getByRole("dialog", { name: "Create assignment" });
  await expect(assignment.getByLabel("Assign to")).toHaveValue("aarav");
  await assignment.getByLabel("Assignment title").fill("Fixture draft");
  await page.keyboard.press("Control+k");
  await expect(palette).toBeHidden();
  await expect(assignment.getByLabel("Assignment title")).toHaveValue(
    "Fixture draft",
  );
  await assignment.getByRole("button", { name: "Cancel" }).click();

  await page.keyboard.press("Control+k");
  await input.fill("new department");
  await palette
    .getByRole("option", { name: "New department", exact: true })
    .click();
  await expect(
    page.getByRole("dialog").getByLabel("Department name"),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/employees\/aarav$/);
});

test("a filtered assignment board keeps the project, milestone and assignee through creation and inspection", async ({
  page,
}) => {
  const create = (type: string, payload: Record<string, unknown>) =>
    page.evaluate(
      async (body) => {
        const response = await fetch("/api/action", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error);
        return result.result as { id: string };
      },
      { type, payload },
    );
  const project = await create("project.create", {
    name: "Board filters fixture",
    objective: "Check grouped assignments.",
  });
  const other = await create("project.create", {
    name: "Other filter fixture",
    objective: "Check project isolation.",
  });
  const milestone = await create("milestone.create", {
    projectId: project.id,
    title: "First handoff",
  });
  await create("milestone.create", {
    projectId: other.id,
    title: "Other handoff",
  });
  const filter = new URLSearchParams({
    projectId: project.id,
    milestoneId: milestone.id,
    assigneeId: "aarav",
  });
  await page.goto("/tasks?" + filter);
  const summary = page
    .getByRole("group", { name: "Assignment filters" })
    .getByRole("status");
  await expect(summary).toHaveText("0 assignments");
  await page.getByRole("button", { name: "Create assignment" }).click();
  const dialog = page.getByRole("dialog");
  const projectPicker = dialog.getByRole("combobox", {
    name: "Project",
    exact: true,
  });
  const milestonePicker = dialog.getByRole("combobox", {
    name: "Milestone",
    exact: true,
  });
  await expect(projectPicker).toHaveValue(project.id);
  await expect(milestonePicker).toHaveValue(milestone.id);
  await expect(dialog.getByLabel("Assign to")).toHaveValue("aarav");
  await projectPicker.selectOption(other.id);
  await expect(milestonePicker).toHaveValue("");
  await expect(
    milestonePicker.getByRole("option", { name: "First handoff" }),
  ).toHaveCount(0);
  await projectPicker.selectOption(project.id);
  await milestonePicker.selectOption(milestone.id);
  await dialog.getByLabel("Assignment title").fill("Milestone routing fixture");
  await dialog
    .getByLabel("Instructions")
    .fill("Write an explicitly simulated project update for the test.");
  await dialog
    .getByLabel("Acceptance criteria")
    .fill("Include a brief progress summary.");
  await dialog
    .getByRole("button", { name: "Create assignment", exact: true })
    .click();
  await expect(dialog).toBeHidden();
  await expect(summary).toHaveText("1 assignment");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(page.getByLabel("Filter assignments by assignee")).toHaveValue(
    "aarav",
  );
  await page.getByRole("link", { name: /Milestone routing fixture/ }).click();
  await expect(
    dialog.getByRole("link", { name: "First handoff" }),
  ).toHaveAttribute(
    "href",
    `/projects/${project.id}#milestone-${milestone.id}`,
  );
  await dialog.getByRole("button", { name: "Close dialog" }).click();
  await expect(summary).toHaveText("1 assignment");
  await page.getByLabel("Filter assignments by project").selectOption(other.id);
  await expect(page.getByLabel("Filter assignments by milestone")).toHaveValue(
    "",
  );
  await expect(summary).toHaveText("0 assignments");
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page).toHaveURL(/\/tasks$/);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

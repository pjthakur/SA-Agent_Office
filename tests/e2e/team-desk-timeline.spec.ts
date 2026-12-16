import { expect, test } from "playwright/test";
import type { Snapshot, Task } from "../../src/lib/contracts";
import { makeSeed } from "../../src/lib/seed";

const time = (second: number) =>
  new Date(Date.UTC(2026, 11, 9, 8, 0, second)).toISOString();

for (const width of [390, 1440]) {
  test(`selecting a blocked colleague shows their assignment history and exact reviewed file at ${width}px`, async ({
    page,
  }) => {
    const state: Snapshot = { ...makeSeed(), workerOnline: false };
    const task: Task = {
      id: "desk-fixture",
      title: "Fixture delivery",
      employeeId: "alex",
      stage: "production",
      status: "blocked",
      requiredSkills: [],
      instructions: "Simulated local task.",
      acceptanceCriteria: "",
      priority: 1,
      createdAt: time(0),
      attempts: 2,
      maxAttempts: 3,
      timeoutSeconds: 90,
      inputArtifactIds: [],
      error: "Fixture connection interrupted.",
      model: "auto",
      simulated: true,
      context: {
        employeeVersion: 1,
        prompt: "",
        references: [],
        permissions: [],
        capturedAt: time(0),
      },
    };
    state.tasks = [
      task,
      {
        ...task,
        id: "working-assignment",
        title: "Another assignment",
        error: undefined,
        status: "working",
        leaseOwner: "fixture",
        leaseExpiresAt: "2099-12-09T00:00:00.000Z",
      },
      {
        ...task,
        id: "older-assignment",
        title: "Earlier assignment",
        status: "completed",
      },
    ];
    state.events = [
      ["task.created", 0, "Assignment added."],
      ["task.started", 1, "First sandbox attempt."],
      ["task.timeout", 11, "First attempt timed out."],
      ["task.retried", 13, "Founder requested a retry."],
      ["task.started", 14, "Second sandbox attempt."],
      ["task.network", 29, task.error!],
    ].map(([type, seconds, message], index) => ({
      id: String(index),
      type: String(type),
      timestamp: time(Number(seconds)),
      message: String(message),
      taskId: task.id,
      employeeId: "alex",
    }));
    state.events.push(
      {
        id: "other",
        type: "task.runtime",
        employeeId: "sarah",
        timestamp: time(35),
        message: "A different colleague's failure.",
      },
      {
        id: "config",
        type: "employee.updated",
        employeeId: "alex",
        timestamp: time(32),
        message: "Updated role responsibilities.",
      },
    );
    const hash = "a".repeat(64);
    state.artifacts = [
      {
        id: "reviewed-output",
        taskId: task.id,
        employeeId: "alex",
        title: "Fixture output",
        version: 1,
        hash,
        createdAt: time(0),
        status: "in_review",
        simulated: true,
      },
    ];
    state.reviews = [
      {
        id: "verdict",
        taskId: "independent",
        reviewerId: "sarah",
        artifactId: "reviewed-output",
        artifactVersion: 1,
        artifactHash: hash,
        createdAt: time(25),
        verdict: "fail",
        summary: "Missing supporting evidence.",
        score: 49,
        defects: [],
        simulated: true,
      },
    ];
    await page.route("**/api/**", (route) => {
      const { pathname } = new URL(route.request().url());
      if (pathname === "/api/state") return route.fulfill({ json: state });
      if (pathname === "/api/health") return route.fulfill({ json: {} });
      if (pathname === "/api/events") return route.fulfill({ status: 204 });
      if (pathname === "/api/artifacts/reviewed-output/versions/1")
        return route.fulfill({
          contentType: "text/plain",
          body: "Simulated reviewed output.",
        });
      return route.abort();
    });
    await page.setViewportSize({ width, height: 850 });
    await page.goto("/office?floor=studio");
    const team = page.getByTestId("office-roster");
    await team
      .getByRole("combobox", { name: "Filter office team" })
      .selectOption("attention");
    await team.getByRole("button", { name: "Focus on Alex Morgan" }).click();
    const person = team.getByRole("region", { name: "Selected colleague" });
    await expect(person).toBeFocused();
    await expect(
      person.getByRole("heading", { name: "Alex Morgan" }),
    ).toBeInViewport();
    const timeline = person.getByRole("region", { name: "Activity timeline" });
    const filter = timeline.getByLabel("Timeline assignment");
    await expect(filter).toHaveValue(task.id);
    const rows = timeline.getByRole("listitem");
    await expect(rows).toHaveCount(4);
    await expect(rows.first()).toContainText(task.error!);
    await expect(rows.first()).toContainText("15s");
    await expect(rows.nth(1)).toContainText("Review failed");
    await expect(
      timeline.getByText("Updated role responsibilities."),
    ).toHaveCount(0);
    await timeline
      .getByRole("button", { name: "Show earlier activity" })
      .click();
    await expect(rows).toHaveCount(7);
    state.tasks.push({
      ...task,
      id: "new-blocker",
      title: "Another blocked assignment",
      startedAt: time(31),
      error: "Additional required evidence.",
    });
    state.revision++;
    await page.evaluate(() =>
      document.dispatchEvent(new Event("visibilitychange")),
    );
    await expect(filter).toHaveValue("new-blocker");
    await expect(
      person.getByRole("link", { name: "Another blocked assignment" }),
    ).toBeVisible();
    await filter.selectOption("");
    await expect(rows.first()).toContainText("Updated role responsibilities.");
    await expect(
      timeline.getByText("A different colleague's failure."),
    ).toHaveCount(0);
    await filter.selectOption("older-assignment");
    state.tasks = state.tasks.filter((item) => item.id !== "new-blocker");
    state.revision++;
    await page.evaluate(() =>
      document.dispatchEvent(new Event("visibilitychange")),
    );
    await expect(
      person.getByRole("link", { name: task.title, exact: true }),
    ).toBeVisible();
    await expect(filter).toHaveValue("older-assignment");
    await expect(rows).toHaveCount(1);
    await expect(
      timeline.getByRole("link", { name: "Open assignment" }),
    ).toHaveAttribute("href", "/tasks/older-assignment");
    await filter.selectOption(task.id);
    const output = timeline.getByRole("link", { name: "Fixture output, v1" });
    await expect(output).toHaveAttribute(
      "href",
      `/deliverables/reviewed-output?version=1&hash=${hash}`,
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await output.click();
    await expect(page.locator("pre.document-preview")).toHaveText(
      "Simulated reviewed output.",
    );
  });
}

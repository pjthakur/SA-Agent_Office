// Every record here is a fixture. The engine writes the runs in a temporary
// folder and the browser receives them in place of the company's own records.
import { execFileSync } from "node:child_process";
import { test, expect, type Page } from "playwright/test";
import type { Snapshot, Task } from "../../src/lib/contracts";

interface Fixture {
  base: Snapshot;
  failedRun: string;
  approvedRun: string;
  activeRun: string;
}
const { base, failedRun, approvedRun, activeRun } = JSON.parse(
  execFileSync(
    process.execPath,
    ["--import", "tsx", "tests/support/console-fixture.ts"],
    { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  ),
) as Fixture;

/** Serve the fixture and let a test change it like a live update would. */
async function serve(page: Page, patch: (state: Snapshot) => void = () => {}) {
  const state = structuredClone(base);
  state.settings.workerHeartbeat = new Date().toISOString();
  patch(state);
  const actions: { type: string; payload: Record<string, unknown> }[] = [];
  let beating = state.workerOnline;
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (beating) state.settings.workerHeartbeat = new Date().toISOString();
    if (path === "/api/state") return route.fulfill({ json: state });
    if (path === "/api/health") return route.fulfill({ json: {} });
    if (path === "/api/events")
      return route.fulfill({
        contentType: "text/event-stream",
        body: `retry: 400\n\ndata: ${JSON.stringify({
          revision: state.revision,
          workerOnline: state.workerOnline,
          workerHeartbeat: state.settings.workerHeartbeat,
        })}\n\n`,
      });
    if (path === "/api/action") {
      const request = route.request().postDataJSON();
      actions.push(request);
      const work = state.runs.find((run) => run.id === request.payload?.id);
      if (request.type === "work.finish" || request.type === "work.reopen") {
        work!.finishedAt =
          request.type === "work.finish" ? new Date().toISOString() : undefined;
        work!.name = request.payload.name ?? work!.name;
        state.revision++;
        return route.fulfill({ json: { result: {} } });
      }
      if (request.type === "settings.update") {
        const at = new Date().toISOString();
        Object.assign(state.settings, request.payload);
        for (const task of state.tasks)
          if (task.status === "working") {
            task.status = "cancelled";
            state.events.push({
              id: `stop-${task.id}`,
              timestamp: at,
              type: "task.cancelled",
              message:
                "Emergency stop requested; worker must terminate the active process.",
              taskId: task.id,
              runId: task.runId,
            });
          }
        state.events.push({
          id: `settings-${at}`,
          timestamp: at,
          type: "settings.updated",
          message:
            "Company controls updated: emergencyStop, paused, runtimeEnabled.",
        });
        state.revision++;
        return route.fulfill({ json: { result: {} } });
      }
    }
    return route.abort();
  });
  return {
    state,
    actions,
    update(change: (state: Snapshot) => void) {
      change(state);
      state.revision++;
    },
    silenceWorker() {
      beating = false;
    },
  };
}

const panel = (page: Page, name: string) =>
  page.getByRole("region", { name, exact: true });
const pageFits = (page: Page) =>
  page.evaluate(() => ({
    wide: document.documentElement.scrollWidth <= window.innerWidth,
    tall: document.documentElement.scrollHeight <= window.innerHeight + 1,
  }));

test.describe("operations console", () => {
  test("fills an ultrawide viewport with eight panels that follow one run", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 5120, height: 1440 });
    await serve(page);
    await page.goto(`/console?run=${failedRun}`);
    await expect(page.locator('[data-slot="console"]')).toHaveAttribute(
      "data-layout",
      "ultrawide",
    );
    for (const name of [
      "Work library",
      "Assignments",
      "Virtual office",
      "Timeline",
      "Run progress",
      "Usage",
      "Quality and approvals",
      "Deliverables",
    ])
      await expect(panel(page, name)).toBeVisible();
    expect(await pageFits(page)).toEqual({ wide: true, tall: true });

    // The failed rule, who owns the file, both versions and no release.
    const failure = panel(page, "Why this run stopped");
    await expect(failure).toContainText("Stopped at Final audit");
    await expect(failure).toContainText("Field unit missing");
    await expect(failure).toContainText("Sofia Reyes");
    await expect(
      failure.getByRole("link", { name: "Version 2", exact: true }),
    ).toHaveAttribute("href", /version=2&hash=[a-f0-9]{64}/);
    await expect(
      failure.getByRole("link", { name: "Original, version 1" }),
    ).toHaveAttribute("href", /version=1&hash=[a-f0-9]{64}/);
    const files = panel(page, "Deliverables");
    await expect(files.locator('[data-slot="run-release"]')).toContainText(
      "Unavailable",
    );
    await expect(files.getByText("Version 2, corrected")).toBeVisible();

    // The approved run replaces it in every panel at once.
    await page.getByRole("combobox", { name: /^Run: / }).click();
    await page
      .getByRole("option", { name: /Fixture approved by the founder/ })
      .click();
    await expect(page).toHaveURL(new RegExp(`run=${approvedRun}`));
    await expect(failure).toHaveCount(0);
    await expect(files.locator('[data-slot="run-release"]')).toContainText(
      "You approved 5 exact file versions.",
    );
    await expect(
      panel(page, "Quality and approvals").locator('[data-slot="approval"]'),
    ).toHaveCount(1);
  });

  test("keeps the selected run and task through live updates and a reload", async ({
    page,
  }) => {
    const live = await serve(page);
    await page.setViewportSize({ width: 2560, height: 1300 });
    await page.goto("/console");
    // The run in progress is the default.
    await expect(
      page.getByRole("combobox", { name: "Run: Fixture in progress" }),
    ).toBeVisible();
    await page.goto(`/console?run=${failedRun}`);
    const assignments = panel(page, "Assignments");
    const row = assignments.locator('[data-slot="console-task"]').last();
    await row.getByRole("button").click();
    await expect(row.getByRole("button")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    const chosen = page.url();
    expect(chosen).toContain("task=");
    live.update((state) => {
      state.runs.push({
        ...structuredClone(state.runs.find((item) => item.id === activeRun)!),
        id: "fixture-newer",
        name: "Fixture started later",
        createdAt: new Date().toISOString(),
      });
    });
    await page.getByRole("combobox", { name: /^Run: / }).click();
    await expect(
      page.getByRole("option", { name: /Fixture started later/ }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    expect(page.url()).toBe(chosen);
    await expect(row.getByRole("button")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await page.reload();
    await expect(
      page.getByRole("combobox", { name: "Run: Fixture stopped at audit" }),
    ).toBeVisible();
    await expect(row.getByRole("button")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  test("panels collapse, reopen and resize from the keyboard", async ({
    page,
  }) => {
    await serve(page);
    await page.setViewportSize({ width: 2560, height: 1300 });
    await page.goto(`/console?run=${failedRun}`);
    const office = panel(page, "Virtual office");
    const width = async () => (await office.boundingBox())!.width;
    const before = await width();
    const handle = page
      .locator('[role="separator"][aria-orientation="vertical"]')
      .nth(2);
    await handle.focus();
    await page.keyboard.press("ArrowRight");
    await expect.poll(width).toBeGreaterThan(before);
    await page.getByRole("button", { name: "Collapse Deliverables" }).click();
    const open = page.getByRole("button", { name: "Open Deliverables" });
    await expect(open).toBeVisible();
    await expect
      .poll(async () =>
        Math.round((await panel(page, "Deliverables").boundingBox())!.width),
      )
      .toBe(44);
    await page.reload();
    await expect(open).toBeVisible();
    await open.click();
    await expect(
      panel(page, "Deliverables").locator('[data-slot="console-file"]'),
    ).toHaveCount(5);
  });

  test("focus mode hides the app frame and Escape brings it back", async ({
    page,
  }) => {
    await serve(page);
    await page.goto("/console");
    const navigation = page.getByRole("navigation", {
      name: "Main navigation",
    });
    await expect(navigation).toBeVisible();
    await page.getByRole("button", { name: "Focus mode" }).click();
    await expect(navigation).toBeHidden();
    await expect(
      page.getByRole("button", { name: "Emergency stop" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(navigation).toBeVisible();
    await page.getByRole("button", { name: "Focus mode" }).click();
    await page.getByRole("button", { name: "Exit focus" }).click();
    await expect(navigation).toBeVisible();
  });

  for (const [width, height] of [
    [1440, 900],
    [1024, 768],
    [768, 1024],
    [390, 844],
  ])
    test(`keeps the run summary and stop control at ${width} by ${height}`, async ({
      page,
    }) => {
      await serve(page);
      await page.setViewportSize({ width, height });
      await page.goto(`/console?run=${failedRun}`);
      const summary = page.getByRole("status", { name: "Selected run" });
      const stop = page.getByRole("button", { name: "Emergency stop" });
      await expect(summary).toContainText("Stopped at audit");
      for (const tab of ["Checks", "Files", "Usage", "Tasks", "Progress"]) {
        await page.getByRole("tab", { name: tab }).click();
        await expect(page.getByRole("tabpanel", { name: tab })).toBeVisible();
      }
      await expect(panel(page, "Why this run stopped")).toBeVisible();
      await page.mouse.move(width * 0.75, height * 0.75);
      await page.mouse.wheel(0, 1600);
      await expect(stop).toBeInViewport({ ratio: 1 });
      await expect(summary).toBeInViewport();
      expect((await pageFits(page)).wide).toBe(true);
    });
});

test.describe("emergency stop and liveness", () => {
  test("highlights the working desk and holds still for reduced motion", async ({
    page,
  }) => {
    await serve(page);
    await page.goto(`/console?run=${activeRun}`);
    const desk = page.locator('[data-slot="active-desk"]');
    await expect(desk).toHaveCount(1);
    const moving = () =>
      desk.evaluate(
        (element) =>
          element
            .getAnimations({ subtree: true })
            .filter((item) => item.playState === "running").length,
      );
    await expect.poll(moving).toBeGreaterThan(0);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.reload();
    await expect(desk).toHaveCount(1);
    expect(await moving()).toBe(0);
  });

  test("asks first, then reports only what the record confirms", async ({
    page,
  }) => {
    const live = await serve(page);
    await page.goto(`/console?run=${activeRun}`);
    const summary = page.getByRole("status", { name: "Selected run" });
    await expect(summary).toContainText("Running");
    const stop = page.getByRole("button", { name: "Emergency stop" });
    await stop.click();
    const question = page.getByRole("alertdialog");
    await question.getByRole("button", { name: "Cancel" }).click();
    expect(live.actions).toHaveLength(0);
    await stop.click();
    live.silenceWorker();
    await question.getByRole("button", { name: "Stop everything" }).click();
    const notice = page.locator("[data-stop-phase]");
    await expect(notice).toHaveAttribute("data-stop-phase", "waiting");
    await expect(notice).toContainText("waiting for the worker");
    expect(live.actions).toEqual([
      {
        type: "settings.update",
        payload: { emergencyStop: true, paused: true, runtimeEnabled: false },
      },
    ]);
    await expect(
      page.getByRole("button", { name: "Stop is active" }),
    ).toBeDisabled();
    // A heartbeat after the stop is the worker's confirmation.
    live.update((state) => {
      state.settings.workerHeartbeat = new Date(
        Date.now() + 1500,
      ).toISOString();
    });
    await expect(notice).toHaveAttribute("data-stop-phase", "received");
    await expect(notice).toContainText("worker confirmed");
  });

  test("says so when the worker never confirms the stop", async ({ page }) => {
    await serve(page, (state) => {
      state.workerOnline = false;
      state.settings.emergencyStop = true;
      state.settings.paused = true;
      state.events.push({
        id: "fixture-stop",
        timestamp: new Date().toISOString(),
        type: "settings.updated",
        message:
          "Company controls updated: emergencyStop, paused, runtimeEnabled.",
      });
      state.settings.workerHeartbeat = "2026-12-01T00:00:00.000Z";
    });
    await page.goto("/console");
    const notice = page.locator("[data-stop-phase]");
    await expect(notice).toHaveAttribute("data-stop-phase", "unconfirmed");
    await expect(notice).toContainText("cannot confirm that every process");
  });

  test("never shows a stale worker's assignment as running", async ({
    page,
  }) => {
    await serve(page, (state) => {
      state.workerOnline = false;
      state.settings.workerHeartbeat = "2026-12-01T00:00:00.000Z";
    });
    await page.goto(`/console?run=${activeRun}`);
    const summary = page.getByRole("status", { name: "Selected run" });
    await expect(summary).toContainText("Not running");
    const main = page.locator("main");
    for (const word of ["Running", "Working"])
      await expect(main.getByText(word, { exact: true })).toHaveCount(0);
    await expect(page.locator('[data-slot="active-desk"]')).toHaveCount(0);
    await page.goto("/archive");
    await expect(main.getByText("Running", { exact: true })).toHaveCount(0);
  });
});

test.describe("finished work", () => {
  test("moves to the library only when the founder says it is done", async ({
    page,
  }) => {
    const live = await serve(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/console?run=${approvedRun}`);
    await page.getByRole("button", { name: "Mark as done" }).click();
    const dialog = page.getByRole("dialog", { name: "Mark this work as done" });
    await dialog
      .getByRole("textbox", { name: "Folder name" })
      .fill("Refund pack");
    await dialog.getByLabel("Download the folder to this computer").click();
    await dialog.getByRole("button", { name: "Mark as done" }).click();
    await expect(dialog).toHaveCount(0);
    expect(live.actions).toEqual([
      {
        type: "work.finish",
        payload: { id: approvedRun, name: "Refund pack" },
      },
    ]);

    // Its tasks and files leave the working screens.
    const tasks = live.state.tasks.filter((task) => task.runId === approvedRun);
    await page
      .getByRole("navigation", { name: "Main navigation" })
      .getByRole("link", { name: "Task board" })
      .click();
    await expect(
      page.getByRole("link", {
        name: `${tasks.length} more in finished work`,
      }),
    ).toBeVisible();
    for (const task of tasks)
      await expect(page.locator(`a[href^="/tasks/${task.id}"]`)).toHaveCount(0);

    // The library keeps it under its own name, ready to download or reopen.
    await page.getByRole("link", { name: /more in finished work/ }).click();
    const row = page.getByRole("link", { name: "Refund pack" }).first();
    await expect(row).toBeVisible();
    await row.click();
    const record = page.locator('[data-slot="run-record"]');
    await expect(
      record.getByRole("link", { name: "Download the folder for Refund pack" }),
    ).toHaveAttribute("href", `/api/work/${approvedRun}/folder.zip`);
    await record.getByRole("button", { name: "Reopen" }).click();
    await expect(
      record.getByRole("button", { name: "Mark as done" }),
    ).toBeVisible();
    expect(live.actions.at(-1)).toEqual({
      type: "work.reopen",
      payload: { id: approvedRun },
    });
  });

  test("asks before closing work that is still open", async ({ page }) => {
    const live = await serve(page);
    await page.goto(`/console?run=${activeRun}`);
    await page.getByRole("button", { name: "Mark as done" }).click();
    const dialog = page.getByRole("dialog", { name: "Mark this work as done" });
    await expect(dialog).toContainText("Still open:");
    await dialog.getByRole("button", { name: "Mark as done" }).click();
    await expect(dialog).toContainText(
      "Confirm that the open work can be cancelled first.",
    );
    expect(live.actions).toHaveLength(0);
  });
});

test.describe("the workspace frame", () => {
  test("stays in place between screens and keeps filters on Back", async ({
    page,
  }) => {
    await serve(page);
    const requests: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("/api/state")) requests.push(request.url());
    });
    await page.goto("/deliverables");
    await expect(page.locator('[data-slot="deliverable-row"]')).not.toHaveCount(
      0,
    );
    const loaded = requests.length;
    const frame = page.locator("#workspace-navigation");
    await frame.evaluate((element) => {
      element.dataset.mark = "kept";
    });
    const search = page.getByRole("textbox", { name: "Search deliverables" });
    await search.fill("neha");
    await expect(page).toHaveURL(/\?q=neha$/);
    await page.locator('[data-slot="deliverable-row"] a').first().click();
    await expect(page).toHaveURL(/\/deliverables\/.+/);
    await page.goBack();
    await expect(search).toHaveValue("neha");
    await expect(frame).toHaveAttribute("data-mark", "kept");
    expect(requests).toHaveLength(loaded);
  });

  test("opens in the saved theme before any script has loaded", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem("sa-theme", "light");
      localStorage.setItem("sa-palette", "sage");
    });
    await page.route("**/*.js*", (route) => route.abort());
    await page.goto("/", { waitUntil: "commit" });
    const root = page.locator("html");
    await expect(root).toHaveAttribute("data-theme", "light");
    await expect(root).toHaveAttribute("data-palette", "sage");
  });
});

test.describe("run archive", () => {
  test("answers what was and was not approved from either run", async ({
    page,
  }) => {
    await serve(page);
    await page.goto("/archive");
    const filters = page.getByRole("group", { name: "Library filters" });
    await filters
      .getByRole("textbox", { name: "Search the library" })
      .fill("approved by the founder");
    await expect(filters.getByRole("status")).toHaveText("1 record");
    await page
      .getByRole("link", { name: "Fixture approved by the founder" })
      .first()
      .click();
    const record = page.locator('[data-slot="run-record"]');
    await expect(record).toContainText("You approved 5 exact file versions.");
    const corrected = record
      .locator('[data-slot="archive-task"]')
      .filter({ hasText: "Neha Rao" });
    await expect(corrected).toHaveCount(1);
    await corrected.locator("summary").first().click();
    await expect(corrected.getByText("Attempt 1").first()).toBeVisible();
    await expect(corrected.getByText("Corrections to this task")).toBeVisible();
    await expect(corrected.getByText("Not approved")).toHaveCount(1);
    await expect(corrected.getByText("Approved by you")).toHaveCount(1);

    // An exact version opens, and Back returns to the same run and search.
    const place = page.url();
    expect(place).toContain("q=approved");
    const original = corrected.getByRole("link", {
      name: "Version 1",
      exact: true,
    });
    await expect(original).toHaveAttribute("href", /version=1&hash=/);
    await original.click();
    await expect(page).toHaveURL(/\/deliverables\//);
    await page.goBack();
    await expect(page).toHaveURL(place);
    await expect(record).toBeVisible();

    await page.goto(`/archive/${failedRun}`);
    await expect(record).toContainText("Stopped at audit");
    await expect(record).toContainText("founder approval was never requested");
    await expect(record.getByText("Approved by you")).toHaveCount(0);
    await expect(
      page.getByRole("navigation", { name: "breadcrumb" }),
    ).toContainText("Fixture stopped at audit");
  });

  test("finds a run by task ID, status and date and restores the place", async ({
    page,
  }) => {
    await serve(page);
    const task = base.tasks.find((item) => item.runId === failedRun)!;
    await page.goto("/archive");
    const filters = page.getByRole("group", { name: "Library filters" });
    const count = filters.getByRole("status");
    await expect(count).toHaveText("3 records");
    await filters
      .getByRole("textbox", { name: "Search the library" })
      .fill(`SA-${task.id.slice(-5).toUpperCase()}`);
    await expect(count).toHaveText("1 record");
    await filters.getByRole("textbox", { name: "Search the library" }).fill("");
    await filters
      .getByRole("combobox", { name: "Filter runs by status" })
      .selectOption("approved");
    await expect(count).toHaveText("1 record");
    const navigation = page.getByRole("navigation", {
      name: "Main navigation",
    });
    await navigation.getByRole("link", { name: "Task board" }).click();
    await expect(page).toHaveURL(/\/tasks$/);
    await navigation.getByRole("link", { name: "Work library" }).click();
    await expect(page).toHaveURL(/status=approved/);
    await expect(count).toHaveText("1 record");
    await filters.getByLabel("From date").fill("2035-01-01");
    await expect(count).toHaveText("0 records");
  });
});

test("long closed and deliverable lists scroll without growing the page", async ({
  page,
}) => {
  await serve(page, (state) => {
    const task = state.tasks.find((item) => item.status === "completed")!;
    const file = state.artifacts[0];
    const extra: Task[] = [];
    for (let i = 0; i < 120; i++) {
      extra.push({
        ...task,
        id: `fixture-closed-${i}`,
        title: `Closed fixture ${i}`,
        runId: undefined,
      });
      state.artifacts.push({
        ...file,
        id: `fixture-file-${i}`,
        title: `File fixture ${i}`,
        runId: undefined,
      });
    }
    state.tasks.push(...extra);
  });
  await page.setViewportSize({ width: 1440, height: 800 });
  for (const [path, label] of [
    ["/tasks", "Closed assignments"],
    ["/deliverables", "Deliverables list"],
  ]) {
    await page.goto(path);
    const list = page.getByRole("region", { name: label, exact: true });
    const size = () =>
      list.evaluate((element) => ({
        overflows: element.scrollHeight > element.clientHeight,
        top: element.scrollTop,
      }));
    await expect.poll(async () => (await size()).overflows).toBe(true);
    expect(await pageFits(page)).toEqual({ wide: true, tall: true });
    await list.focus();
    await page.keyboard.press("End");
    await expect.poll(async () => (await size()).top).toBeGreaterThan(50);
    await page.keyboard.press("Home");
    await expect.poll(async () => (await size()).top).toBe(0);
    await list.hover();
    await page.mouse.wheel(0, 300);
    await expect.poll(async () => (await size()).top).toBeGreaterThan(50);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  }
});

test("private screens ask search engines to stay away", async ({ request }) => {
  for (const path of ["/", "/console", "/archive", "/api/state"]) {
    const response = await request.get(path);
    expect(response.headers()["x-robots-tag"]).toBe("noindex, nofollow");
  }
  expect(await (await request.get("/")).text()).toMatch(
    /<meta name="robots" content="noindex/,
  );
});

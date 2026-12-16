import { expect, test } from "playwright/test";
import { workspace } from "./support/simulated-tasks";

test("the room directory identifies both kinds of desk work when graphics are unavailable", async ({
  page,
  baseURL,
}) => {
  const { create, task, change } = await workspace(page, baseURL!);
  const prerequisite = await create("Held evidence " + Date.now(), {
    employeeId: "neha",
    hold: true,
  });
  const waiting = await create("Waiting on evidence " + Date.now(), {
    employeeId: "alex",
    dependsOn: [prerequisite.id],
  });
  const approval = await create("Separate draft " + Date.now(), {
    employeeId: "alex",
    requiresApproval: true,
  });
  await expect
    .poll(async () => (await task(approval.id)).status)
    .toBe("awaiting_approval");
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "gpu", {
      configurable: true,
      value: undefined,
    });
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      configurable: true,
      value: () => null,
    });
  });
  await page.goto("/office?floor=engineering");
  const directory = page.getByRole("region", { name: "Office room directory" });
  await directory.getByRole("searchbox").fill("Alex Morgan");
  await directory.locator("summary").click();
  const person = directory.getByRole("button", { name: "Alex Morgan" });
  await expect(person).toHaveAccessibleDescription(
    "Waiting on tasks, Needs your approval",
  );
  await person.click();
  const selected = page.getByRole("region", { name: "Selected colleague" });
  await expect(
    selected.getByRole("region", { name: "Waiting on tasks" }),
  ).toContainText(prerequisite.title);
  await expect(
    selected.getByRole("region", { name: "Needs your approval" }),
  ).toContainText(approval.title);
  for (const id of [approval.id, waiting.id, prerequisite.id])
    await change("task.cancel", { id });
});

test("a waiting desk identifies a cross-floor prerequisite and can approve its saved output", async ({
  page,
  baseURL,
}) => {
  const { create, state, task } = await workspace(page, baseURL!);
  const tag = Date.now();
  const brief = await create(`Engineering brief ${tag}`, {
    employeeId: "alex",
    requiresApproval: true,
  });
  const delivery = await create(`Research handoff ${tag}`, {
    employeeId: "neha",
    dependsOn: [brief.id],
  });
  await expect
    .poll(async () => (await task(brief.id)).status)
    .toBe("awaiting_approval");

  await page.goto("/office?floor=lab");
  const map = page.getByRole("region", { name: "Interactive floor plan" });
  const marker = map.getByRole("button", {
    name: /Desk of Neha Rao:.*waiting/i,
  });
  await marker.click();
  const selected = page.getByRole("region", { name: "Selected colleague" });
  const blockers = selected.getByRole("region", { name: "Waiting on tasks" });
  await expect(blockers).toContainText(delivery.title);
  const list = blockers.getByRole("list", {
    name: `Prerequisites for ${delivery.title}`,
  });
  await expect(list.getByRole("link", { name: brief.title })).toHaveAttribute(
    "href",
    "/tasks/" + brief.id,
  );
  await expect(list).toContainText("Alex Morgan");
  await expect(list).toContainText(/awaiting approval/i);
  expect((await task(delivery.id)).attempts).toBe(0);
  await list.getByRole("button", { name: "Review output" }).click();
  const review = page.getByRole("dialog", { name: "Review output" });
  await expect(review.locator("pre")).toContainText(brief.title);
  await expect(review.locator("pre")).toContainText("SIMULATED EXECUTION");
  const gate = (await state()).approvals.find(
    (item) => item.taskId === brief.id,
  )!;
  const fileId = gate.artifactIds[0];
  await expect(
    review.getByRole("link", { name: "Download v1" }),
  ).toHaveAttribute("href", new RegExp(gate.artifactHashes[fileId]));
  await review
    .getByLabel("Decision note (optional)")
    .fill("Ready for the research handoff.");
  await review.getByRole("button", { name: "Approve", exact: true }).click();
  await expect(review).toBeHidden();
  await expect
    .poll(async () => (await task(delivery.id)).status)
    .toBe("completed");
  await expect(marker).toHaveCount(0);
  await expect(selected).toContainText("Neha Rao");
  await expect(page).toHaveURL(/\/office\?floor=lab&desk=neha/);
  expect(
    (await state()).approvals.find((item) => item.id === gate.id),
  ).toMatchObject({
    status: "approved",
    reason: "Ready for the research handoff.",
  });
});

test.describe("mobile desk review", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("a phone opens a marked desk from the overview and keeps every decision tied to the opened version", async ({
    page,
    baseURL,
  }) => {
    const { create, state, change, task } = await workspace(page, baseURL!);
    const parent = await create(`Approval at the desk ${Date.now()}`, {
      employeeId: "alex",
      requiresApproval: true,
    });
    await expect
      .poll(async () => (await task(parent.id)).status)
      .toBe("awaiting_approval");
    const dependent = await create(`Waiting research ${Date.now()}`, {
      employeeId: "neha",
      dependsOn: [parent.id],
    });
    await page.goto("/");
    await page.getByLabel("Dashboard office floor").selectOption("engineering");
    await page
      .getByRole("button", { name: /Desk of Alex Morgan:.*approval/i })
      .tap();
    const selected = page.getByRole("region", { name: "Selected colleague" });
    const approvals = selected.getByRole("region", {
      name: "Needs your approval",
    });
    await expect(approvals).toContainText(parent.title);
    await selected
      .getByRole("button", { name: "Show Alex Morgan on floor" })
      .tap();
    const focusedMarker = page.getByRole("button", {
      name: /Desk of Alex Morgan:.*approval/i,
    });
    await expect(
      focusedMarker.getByText("Alex", { exact: true }),
    ).toBeVisible();
    await page.reload();
    const openReview = approvals.getByRole("button", { name: "Review output" });
    await expect(openReview).toBeVisible();
    const gate = (await state()).approvals.find(
      (item) => item.taskId === parent.id,
    )!;
    const fileRoute = "**/api/artifacts/" + gate.artifactIds[0] + "?*";
    await page.route(fileRoute, (route) =>
      route.fulfill({ status: 503, body: "" }),
    );
    await openReview.tap();
    const review = page.getByRole("dialog", { name: "Review output" });
    await expect(review.getByRole("alert")).toContainText(
      "could not be loaded",
    );
    await expect(
      review.getByRole("button", { name: "Approve", exact: true }),
    ).toBeDisabled();
    await page.unroute(fileRoute);
    await review.getByRole("button", { name: "Retry preview" }).tap();
    await expect(review.locator("pre")).toContainText(parent.title);

    // A founder decision in another session retires the open version.
    await change("approval.resolve", {
      id: gate.id,
      approved: false,
      reason: "Revise the example.",
    });
    await change("task.retry", { id: parent.id });
    await expect
      .poll(async () => (await task(parent.id)).status)
      .toBe("awaiting_approval");
    await expect(review).toContainText(
      "This version is no longer awaiting approval.",
    );
    await expect(
      review.getByRole("button", { name: "Approve", exact: true }),
    ).toHaveCount(0);
    await review.getByRole("button", { name: /close/i }).tap();
    await openReview.tap();
    await expect(
      review.getByRole("link", { name: "Download v2" }),
    ).toBeVisible();
    await review
      .getByLabel("Decision note (optional)")
      .fill("Please add the source.");
    await review.getByRole("button", { name: "Request changes" }).tap();
    await expect(review).toBeHidden();
    await expect
      .poll(async () => (await task(parent.id)).status)
      .toBe("blocked");
    expect((await task(dependent.id)).attempts).toBe(0);
    await expect(
      page.getByRole("button", { name: /Desk of Alex Morgan:.*approval/i }),
    ).toHaveCount(0);
    expect(
      (await state()).approvals
        .filter((record) => record.taskId === parent.id)
        .at(-1),
    ).toMatchObject({
      status: "rejected",
      reason: "Please add the source.",
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await change("task.cancel", { id: dependent.id });
  });
});

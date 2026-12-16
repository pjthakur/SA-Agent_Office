import { expect, test } from "playwright/test";
import type { Task } from "../../src/lib/contracts";
import { workspace } from "./support/simulated-tasks";

test("task dependencies wait for every prerequisite and its founder decision", async ({
  page,
  baseURL,
}) => {
  const { change, create, state, task } = await workspace(page, baseURL!);
  const tag = Date.now();
  const first = `Initial brief ${tag}`,
    second = `Source check ${tag}`,
    last = `Final summary ${tag}`;
  const source = await create(second, { hold: true });
  const dialog = page.getByRole("dialog");
  async function start(title: string) {
    await page
      .getByRole("button", { name: "Create assignment", exact: true })
      .click();
    await dialog.getByLabel("Assignment title").fill(title);
    await dialog
      .getByLabel("Instructions")
      .fill("Produce a simulated company brief.");
    await dialog
      .getByLabel("Acceptance criteria")
      .fill("Save a short test output.");
  }
  async function save() {
    const creating = page.waitForResponse(
      (r) =>
        r.url().endsWith("/api/action") &&
        r.request().postDataJSON()?.type === "task.create",
    );
    await dialog
      .getByRole("button", { name: "Create assignment", exact: true })
      .click();
    const response = await creating;
    const result = await response.json();
    expect(response.ok(), result.error).toBe(true);
    await expect(dialog).toBeHidden();
    return result.result as Task;
  }
  await page.goto("/tasks");
  await start(first);
  await dialog.getByRole("checkbox", { name: /Require my approval/ }).check();
  await dialog
    .getByRole("combobox", { name: "Queue timing" })
    .selectOption("hold");
  const brief = await save();
  await start(last);
  await dialog
    .locator("summary")
    .filter({ hasText: "Choose prerequisites" })
    .click();
  const search = dialog.getByRole("searchbox", {
    name: "Find prerequisite assignments",
  });
  await search.fill(first);
  await search.press("Enter");
  await dialog.getByRole("checkbox", { name: new RegExp(first) }).check();
  await search.fill(second);
  await dialog.getByRole("checkbox", { name: new RegExp(second) }).check();
  const dependent = await save();
  expect(dependent.dependsOn).toEqual([brief.id, source.id]);
  await expect(
    page.getByRole("article").filter({ hasText: last }),
  ).toContainText("Waiting on 2 prerequisites");
  await page.getByRole("link", { name: new RegExp(last) }).click();
  const relationships = dialog.getByRole("region", {
    name: "Assignment dependencies and approval",
  });
  await relationships.getByRole("link", { name: first }).click();
  await expect(relationships.getByRole("link", { name: last })).toBeVisible();
  await dialog.getByRole("button", { name: "Queue now" }).click();
  await expect
    .poll(async () => (await task(brief.id)).status)
    .toBe("awaiting_approval");
  await expect(
    relationships.getByRole("link", { name: "Review saved output" }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await relationships
    .getByRole("link", { name: "Review saved output" })
    .click();
  const gate = page.getByRole("article", { name: first, exact: true });
  await expect(gate).toBeInViewport();
  expect((await task(dependent.id)).attempts).toBe(0);
  const id = (await state()).approvals.find((a) => a.taskId === brief.id)!.id;
  await expect(page).toHaveURL(new RegExp("#approval-" + id + "$"));
  await gate.getByText("Add a decision note").click();
  await gate
    .getByLabel("Decision note (optional)")
    .fill("Ready for the summary.");
  await gate.getByRole("button", { name: "Approve", exact: true }).click();
  await expect
    .poll(async () => (await task(brief.id)).status)
    .toBe("completed");
  await page.goto("/tasks");
  await expect(
    page.getByRole("article").filter({ hasText: last }),
  ).toContainText("Waiting on 1 prerequisite");
  expect((await task(dependent.id)).attempts).toBe(0);
  await change("task.queue", { id: source.id, mode: "queue" });
  await expect
    .poll(async () => (await task(dependent.id)).status, { timeout: 20000 })
    .toBe("completed");
  expect((await state()).approvals.some((a) => a.taskId === dependent.id)).toBe(
    false,
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("rejecting a task output keeps dependent work waiting until a later output is approved", async ({
  page,
  baseURL,
}) => {
  const { state, task, create } = await workspace(page, baseURL!);
  const parent = await create("Approval revision fixture " + Date.now(), {
    requiresApproval: true,
  });
  const next = await create("Dependent revision fixture " + Date.now(), {
    dependsOn: [parent.id],
  });
  await expect
    .poll(async () => (await task(parent.id)).status)
    .toBe("awaiting_approval");
  await page.goto("/approvals");
  const card = page.getByRole("article", { name: parent.title, exact: true });
  await card.getByText("Add a decision note").click();
  await card
    .getByLabel("Decision note (optional)")
    .fill("Include the missing section.");
  await card.getByRole("button", { name: "Reject", exact: true }).click();
  await expect.poll(async () => (await task(parent.id)).status).toBe("blocked");
  expect((await task(next.id)).attempts).toBe(0);
  await page.goto("/tasks");
  await expect(
    page.getByRole("article").filter({ hasText: next.title }),
  ).toContainText("Prerequisite blocked");
  await page.getByRole("link", { name: new RegExp(parent.title) }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Include the missing section.");
  await dialog.getByRole("button", { name: "Retry assignment" }).click();
  await page
    .getByRole("alertdialog", { name: "Retry this assignment?" })
    .getByRole("button", { name: "Retry", exact: true })
    .click();
  await expect
    .poll(async () => (await task(parent.id)).status, { timeout: 15000 })
    .toBe("awaiting_approval");
  expect((await task(next.id)).attempts).toBe(0);
  await dialog.getByRole("link", { name: "Review saved output" }).click();
  await expect(card.getByRole("link", { name: /^Approval.*, version 2$/ })).toBeVisible();
  await card.getByRole("button", { name: "Approve", exact: true }).click();
  await expect
    .poll(async () => (await task(next.id)).status, { timeout: 20000 })
    .toBe("completed");
  await page.goto("/approvals?view=history");
  await expect(
    page.getByRole("article", { name: parent.title, exact: true }),
  ).toHaveCount(2);
  const gates = (await state()).approvals.filter((a) => a.taskId === parent.id);
  expect(gates.map((a) => a.status)).toEqual(["rejected", "approved"]);
  expect(gates[0].reason).toBe("Include the missing section.");
});

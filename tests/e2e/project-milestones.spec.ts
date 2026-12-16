import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "playwright/test";
import type { Project, Task } from "../../src/lib/contracts";

test("project milestones keep dates and assignment progress across desktop and mobile", async ({
  page,
  baseURL,
}) => {
  const origin = new URL(baseURL!).origin;
  async function seed<T>(type: string, payload: unknown): Promise<T> {
    const response = await page.request.post("/api/action", {
      headers: { Origin: origin },
      data: { type, payload },
    });
    const body = await response.json();
    expect(response.ok(), body.error).toBe(true);
    return body.result as T;
  }
  await seed(
    "login",
    readFileSync(
      path.resolve(".test-runtime/data/local-access-code"),
      "utf8",
    ).trim(),
  );
  const project = await seed<Project>("project.create", {
    name: "Milestone browser fixture",
    objective: "Check a simulated project delivery date and its assignments.",
  });
  const task = await seed<Task>("task.create", {
    projectId: project.id,
    title: "Simulated brief",
    instructions: "Produce an isolated test fixture.",
    simulated: true,
  });
  await page.goto(`/projects/${project.id}`);
  const panel = page.getByRole("region", { name: "Milestones", exact: true });
  const dialog = page.getByRole("dialog");
  await panel.getByRole("button", { name: "Add milestone" }).click();
  await dialog.getByLabel("Milestone name").fill("Draft review");
  await dialog.getByLabel("Due date").fill("2020-05-19");
  await dialog.getByLabel("Description").fill("Collect the project brief.");
  await dialog.getByRole("button", { name: "Add milestone" }).click();
  await expect(dialog).toBeHidden();
  await expect(panel.getByText(/Overdue,/)).toHaveAttribute(
    "datetime",
    "2020-05-19",
  );

  const toggle = panel.getByRole("button", {
    name: "Assignments for Draft review",
    exact: true,
  });
  await toggle.click();
  await expect(panel.getByText("Collect the project brief.")).toBeVisible();
  await panel.getByLabel("Project assignment").selectOption(task.id);
  await panel.getByRole("button", { name: "Link assignment" }).click();
  await expect(
    panel.getByRole("link", {
      name: /View assignments for Draft review, 1 of 1 complete/,
    }),
  ).toBeVisible({ timeout: 30000 });
  await expect(panel.getByRole("progressbar")).toHaveAttribute(
    "aria-valuenow",
    "100",
  );
  await expect(
    panel.getByRole("link", { name: /View assignments/ }),
  ).toHaveAttribute(
    "href",
    new RegExp(`^/tasks\\?projectId=${project.id}&milestoneId=.+`),
  );

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(panel.getByRole("progressbar")).toHaveAttribute(
    "aria-valuenow",
    "100",
  );
  const href = await panel
    .getByRole("link", { name: /View assignments/ })
    .getAttribute("href");
  const milestoneId = new URL(href!, origin).searchParams.get("milestoneId");
  await panel.getByRole("button", { name: "Edit Draft review" }).click();
  await seed("milestone.update", {
    projectId: project.id,
    id: milestoneId,
    dueDate: "2028-12-12",
  });
  await dialog
    .getByRole("combobox", { name: "Status", exact: true })
    .selectOption("reached");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(panel.getByText("Reached", { exact: true })).toBeVisible();
  await expect(panel.getByText(/Overdue,/)).toHaveCount(0);
  await expect(panel.locator("time")).toHaveAttribute("datetime", "2028-12-12");
  await expect(panel.getByText("1 simulated", { exact: true })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await toggle.click();
  await panel
    .getByRole("button", { name: "Remove Simulated brief from this milestone" })
    .click();
  await expect(
    panel.getByText("No assignments", { exact: true }),
  ).toBeVisible();
  await panel.getByLabel("Project assignment").selectOption(task.id);
  await panel.getByRole("button", { name: "Link assignment" }).click();
  await expect(panel.getByRole("progressbar")).toHaveAttribute(
    "aria-valuenow",
    "100",
  );
  await panel.getByRole("button", { name: "Edit Draft review" }).click();
  await dialog.getByRole("button", { name: "Delete…" }).click();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog.getByLabel("Milestone name")).toHaveValue("Draft review");
  await dialog.getByRole("button", { name: "Delete…" }).click();
  await dialog
    .getByRole("button", { name: "Delete milestone", exact: true })
    .click();
  await expect(dialog).toBeHidden();
  await expect(toggle).toHaveCount(0);
  await expect(page.locator(`a[href="/tasks/${task.id}"]`)).toBeVisible();
});

import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "playwright/test";

test("skill and workload preview leads to the actual assignment, including recovery from a manual mismatch", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/tasks");
  await page
    .getByLabel("Local access code")
    .fill(
      readFileSync(
        path.resolve(".test-runtime/data/local-access-code"),
        "utf8",
      ).trim(),
    );
  await page.getByRole("button", { name: "Open headquarters" }).click();
  await page
    .getByRole("button", { name: "Create assignment", exact: true })
    .click();
  const form = page.getByRole("dialog", { name: "Create assignment" });
  const preview = form.getByRole("status", { name: "Assignee preview" });
  const skills = form.getByLabel(/Required skills/);
  const assignee = form.getByRole("combobox", { name: "Assign to" });
  await expect(preview).toContainText("Lightest eligible workload");
  await skills.fill("no matching fixture skill");
  await expect(preview).toContainText(
    "No ready employee matches all required skills.",
  );
  await skills.fill("Synthetic Data");
  await expect(preview).toContainText("Neha");
  await expect(preview).toContainText("Matches all required skills");
  await assignee.selectOption("alex");
  await expect(preview).toContainText(
    "Alex Morgan’s configured skills do not include Synthetic Data.",
  );
  await form.getByRole("button", { name: "Use automatic match" }).click();
  await expect(assignee).toHaveValue("");
  await form.getByLabel("Assignment title").fill("Routing preview check");
  await form.getByLabel("Instructions").fill("Write a simulated sample.");
  await form.getByLabel("Acceptance criteria").fill("Provide one example.");
  const created = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/action") &&
      response.request().postDataJSON()?.type === "task.create",
  );
  await form
    .getByRole("button", { name: "Create assignment", exact: true })
    .click();
  const result = await created;
  expect(result.ok()).toBe(true);
  expect((await result.json()).result).toMatchObject({
    employeeId: "neha",
    simulated: true,
    requiredSkills: ["Synthetic Data"],
  });
  await expect(form).toBeHidden();
});

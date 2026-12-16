import { expect, test } from "playwright/test";
import { createHash } from "node:crypto";
import type { Snapshot } from "../../src/lib/contracts";
import { makeSeed } from "../../src/lib/seed";

test("a pinned deliverable opens its exact file across desktop, phone and browser history", async ({
  page,
}) => {
  const files = ["Original sandbox draft.", "Revised sandbox draft."].map(
    (body, index) => ({
      version: index + 1,
      hash: createHash("sha256").update(body).digest("hex"),
      body,
    }),
  );
  const [first, second] = files;
  const state: Snapshot = { ...makeSeed(), workerOnline: false };
  state.artifacts.push({
    id: "sample",
    title: "Sandbox brief",
    taskId: "sample-task",
    employeeId: "system",
    status: "in_review",
    simulated: true,
    createdAt: "2026-12-09T10:00:00.000Z",
    version: second.version,
    hash: second.hash,
    priorVersions: [{ version: first.version, hash: first.hash }],
  });
  const requests: number[] = [];
  await page.route("**/api/**", (route) => {
    const { pathname, searchParams } = new URL(route.request().url());
    if (pathname === "/api/state") return route.fulfill({ json: state });
    if (pathname === "/api/health") return route.fulfill({ json: {} });
    if (pathname === "/api/events") return route.fulfill({ status: 204 });
    const file = files.find(
      (entry) =>
        pathname === `/api/artifacts/sample/versions/${entry.version}` &&
        entry.hash === searchParams.get("hash"),
    );
    if (!file) return route.abort();
    requests.push(file.version);
    return route.fulfill({ contentType: "text/plain", body: file.body });
  });
  const preview = page.locator("pre.document-preview");
  await page.goto("/deliverables/sample");
  await expect(preview).toHaveText(second.body);
  await expect(page).toHaveURL(new RegExp(`version=2&hash=${second.hash}$`));
  await page.getByRole("link", { name: /^Version 1/ }).click();
  await expect(preview).toHaveText(first.body);
  await expect(page.getByRole("link", { name: "Download v1" })).toHaveAttribute(
    "href",
    `/api/artifacts/sample/versions/1?hash=${first.hash}`,
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  const selector = page.getByRole("combobox", { name: "Version" });
  await expect(selector).toHaveValue("1");
  await expect(preview).toHaveText(first.body);
  await selector.selectOption("2");
  await expect(preview).toHaveText(second.body);
  await page.goBack();
  await expect(preview).toHaveText(first.body);
  const beforeMismatch = requests.length;
  await page.goto(`/deliverables/sample?version=1&hash=${second.hash}`);
  await expect(
    page.getByText(
      "This version and checksum do not match a recorded revision.",
    ),
  ).toBeVisible();
  expect(requests).toHaveLength(beforeMismatch);
  await page.getByRole("link", { name: "Open current version" }).click();
  await expect(preview).toHaveText(second.body);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

import { expect, test } from "playwright/test";
import type { Approval, Snapshot } from "../../src/lib/contracts";
import { makeSeed } from "../../src/lib/seed";

test("founder notes survive retry, decisions enter history, and invalidations report the server outcome", async ({
  page,
}) => {
  const timestamp = "2026-12-09T10:00:00.000Z";
  const hash = "a".repeat(64);
  const requests: { id: string; approved: boolean; reason: string }[] = [];
  let completeRetry!: () => void;
  const retryGate = new Promise<void>((resolve) => {
    completeRetry = resolve;
  });
  const state: Snapshot = { ...makeSeed(), workerOnline: false };
  state.artifacts.push({
    id: "sample-file",
    title: "Sandbox review",
    version: 1,
    hash,
    createdAt: timestamp,
    taskId: "fixture",
    employeeId: "alex",
    status: "in_review",
    simulated: true,
  });
  state.approvals = ["release", "return", "changed"].map((id): Approval => ({
    id,
    title: `Fixture ${id}`,
    status: "pending",
    createdAt: timestamp,
    artifactIds: ["sample-file"],
    artifactHashes: { "sample-file": hash },
  }));
  // Keep the worker and real founder records out of this browser scenario.
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/state") return route.fulfill({ json: state });
    if (url.pathname === "/api/health") return route.fulfill({ json: {} });
    if (url.pathname === "/api/events") return route.fulfill({ status: 204 });
    if (url.pathname !== "/api/action") return route.abort();
    const { type, payload } = route.request().postDataJSON();
    expect(type).toBe("approval.resolve");
    requests.push(payload);
    if (requests.length === 1)
      return route.fulfill({
        status: 503,
        json: { error: "Worker temporarily unavailable." },
      });
    if (requests.length === 2) await retryGate;
    const record = state.approvals.find((item) => item.id === payload.id)!;
    record.status =
      record.id === "changed"
        ? "invalidated"
        : payload.approved
          ? "approved"
          : "rejected";
    record.reason =
      record.status === "invalidated"
        ? "The recorded file changed."
        : payload.reason;
    record.resolvedAt = timestamp;
    state.revision++;
    return route.fulfill({ json: { result: record } });
  });

  await page.goto("/approvals");
  const queue = page.getByRole("region", { name: "Founder approval queue" });
  const entry = (id: string) =>
    queue.getByRole("article", { name: `Fixture ${id}`, exact: true });
  const release = entry("release");
  await expect(
    release.getByText("Simulated workflow, not genuine business output"),
  ).toBeVisible();
  await expect(
    release.getByRole("link", { name: "Sandbox review, version 1", exact: true }),
  ).toHaveAttribute("href", `/deliverables/sample-file?version=1&hash=${hash}`);
  await release.getByText("Add a decision note").click();
  const note = release.getByLabel("Decision note (optional)");
  await note.fill("Approved for the sandbox.");
  await release.getByRole("button", { name: "Approve", exact: true }).click();
  await expect(queue.getByRole("alert")).toHaveText(
    "Worker temporarily unavailable.",
  );
  await expect(note).toHaveValue("Approved for the sandbox.");
  await release.getByRole("button", { name: "Approve", exact: true }).click();
  try {
    await expect(
      release.getByRole("button", { name: "Approve", exact: true }),
    ).toBeDisabled();
    await expect(
      release.getByRole("button", { name: "Reject", exact: true }),
    ).toBeDisabled();
  } finally {
    completeRetry();
  }
  await expect(release).toHaveCount(0);

  const returned = entry("return");
  await returned.getByText("Add a decision note").click();
  await returned
    .getByLabel("Decision note (optional)")
    .fill("Correct the figures in section two.");
  await returned.getByRole("button", { name: "Reject", exact: true }).click();
  await expect(returned).toHaveCount(0);
  await entry("changed")
    .getByRole("button", { name: "Approve", exact: true })
    .click();
  await expect(queue.getByRole("alert")).toHaveText(
    "The recorded file changed.",
  );

  await page.reload();
  await queue.getByRole("button", { name: /History/ }).click();
  await expect(release.getByText("approved", { exact: true })).toBeVisible();
  await expect(release.getByText("Approved for the sandbox.")).toBeVisible();
  await expect(returned.getByText("rejected", { exact: true })).toBeVisible();
  await expect(
    returned.getByText("Correct the figures in section two."),
  ).toBeVisible();
  await expect(
    entry("changed").getByText("invalidated", { exact: true }),
  ).toBeVisible();
  await expect(
    entry("changed").getByText("The recorded file changed."),
  ).toBeVisible();
  await expect(
    queue.getByRole("button", { name: "Approve", exact: true }),
  ).toHaveCount(0);
  expect(requests).toHaveLength(4);
});

test("decision links follow the recorded revision and leave ambiguous legacy records unavailable", async ({
  page,
}) => {
  const timestamp = "2026-12-10T10:00:00.000Z";
  const repeated = "a".repeat(64);
  const unique = "b".repeat(64);
  const state: Snapshot = { ...makeSeed(), workerOnline: false };
  state.artifacts.push({
    id: "versioned",
    title: "Revision fixture",
    version: 3,
    hash: repeated,
    priorVersions: [
      { version: 1, hash: repeated },
      { version: 2, hash: unique },
    ],
    createdAt: timestamp,
    taskId: "fixture",
    employeeId: "alex",
    status: "in_review",
    simulated: true,
  });
  function gate(
    id: string,
    status: Approval["status"],
    hash: string,
    version?: number,
  ): Approval {
    return {
      id,
      title: id,
      status,
      createdAt: timestamp,
      artifactIds: ["versioned"],
      artifactHashes: { versioned: hash },
      ...(version === undefined
        ? {}
        : { artifactVersions: { versioned: version } }),
    };
  }
  state.reviews = [unique, "c".repeat(64)].map((artifactHash, index) => ({
    id: `review-${index}`,
    artifactId: "versioned",
    artifactVersion: 2,
    artifactHash,
    reviewerId: "sarah",
    taskId: "fixture",
    verdict: "pass",
    score: 90,
    summary: "Simulated review",
    defects: [],
    createdAt: timestamp,
    simulated: true,
  }));
  state.artifacts.push({
    ...state.artifacts.find((file) => file.id === "versioned")!,
    id: "incomplete",
    priorVersions: [{ version: 2, hash: unique }],
  });
  state.approvals = [
    {
      ...gate("Incomplete legacy decision", "approved", unique),
      artifactIds: ["incomplete"],
      artifactHashes: { incomplete: unique },
    },
    gate("Prior decision", "approved", repeated, 1),
    gate("Unique legacy decision", "rejected", unique),
    gate("Ambiguous legacy decision", "approved", repeated),
    {
      ...gate("Mismatched decision", "invalidated", unique, 1),
      invalidatedAt: "2026-12-11T10:00:00.000Z",
      reason: "A later revision replaced these files.",
      priorDecision: {
        status: "approved",
        reason: "Approved the original figures.",
        resolvedAt: timestamp,
      },
    },
    gate("Previous pending revision", "pending", repeated, 1),
    gate("Current pending revision", "pending", repeated, 3),
  ];
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/state") return route.fulfill({ json: state });
    if (path === "/api/health") return route.fulfill({ json: {} });
    if (path === "/api/events") return route.fulfill({ status: 204 });
    if (path === "/api/artifacts/versioned/versions/1")
      return route.fulfill({
        contentType: "text/plain",
        body: "First simulated revision",
      });
    return route.abort();
  });
  await page.goto("/approvals");
  const queue = page.getByRole("region", { name: "Founder approval queue" });
  const card = (name: string) =>
    queue.getByRole("article", { name, exact: true });
  await expect(
    card("Previous pending revision").getByText(/Recorded version unavailable/),
  ).toBeVisible();
  await expect(
    card("Current pending revision").getByRole("link", { name: /^Download/ }),
  ).toHaveAttribute(
    "href",
    `/api/artifacts/versioned?version=3&hash=${repeated}`,
  );
  await queue.getByRole("button", { name: /History/ }).click();
  await expect(
    card("Prior decision").getByRole("link", { name: /^Download/ }),
  ).toHaveAttribute(
    "href",
    `/api/artifacts/versioned/versions/1?hash=${repeated}`,
  );
  await expect(
    card("Prior decision").getByRole("link", { name: "Revision fixture, version 1", exact: true }),
  ).toHaveAttribute(
    "href",
    `/deliverables/versioned?version=1&hash=${repeated}`,
  );
  await expect(
    card("Unique legacy decision").getByRole("link", { name: /^Download/ }),
  ).toHaveAttribute(
    "href",
    `/api/artifacts/versioned/versions/2?hash=${unique}`,
  );
  await card("Prior decision")
    .getByRole("link", { name: "Revision fixture, version 1", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Revision fixture", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("First simulated revision", { exact: true }),
  ).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/approvals\?view=history$/);
  const history = queue.getByRole("button", { name: /History/ });
  await expect(history).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(history).toHaveAttribute("aria-pressed", "true");
  const evidence = page.locator('[data-slot="review-evidence"]');
  await expect(
    evidence.getByRole("link", { name: /Revision fixture, version 2 \(b/ }),
  ).toHaveAttribute("href", `/deliverables/versioned?version=2&hash=${unique}`);
  await expect(evidence.getByText(/Revision fixture, version 2 \(c/)).toBeVisible();
  await expect(
    evidence.getByRole("link", { name: /Revision fixture, version 2 \(c/ }),
  ).toHaveCount(0);
  const changed = card("Mismatched decision");
  await expect(queue.getByRole("article").first()).toHaveAttribute(
    "aria-label",
    "Mismatched decision",
  );
  await expect(
    changed.getByText("Previously approved", { exact: true }),
  ).toBeVisible();
  await expect(
    changed.getByText("Approved the original figures.", { exact: true }),
  ).toBeVisible();
  await expect(
    changed.getByText("A later revision replaced these files.", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    changed.locator('time[datetime="2026-12-11T10:00:00.000Z"]'),
  ).toBeVisible();
  for (const label of [
    "Ambiguous legacy decision",
    "Mismatched decision",
    "Incomplete legacy decision",
  ]) {
    await expect(
      card(label).getByText(/Recorded version unavailable/),
    ).toBeVisible();
    await expect(card(label).getByRole("link")).toHaveCount(0);
  }
});

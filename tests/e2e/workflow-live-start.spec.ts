import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "playwright/test";
import type { Settings, Snapshot } from "../../src/lib/contracts";

// Readiness is faked in the browser only, and the start request never leaves it.
test("Start Claude run follows founder attestation, not a billing check the CLI cannot make", async ({
  page,
  baseURL,
}) => {
  const login = await page.request.post("/api/action", {
    headers: { Origin: new URL(baseURL!).origin },
    data: {
      type: "login",
      payload: readFileSync(
        path.resolve(".test-runtime/data/local-access-code"),
        "utf8",
      ).trim(),
    },
  });
  expect(login.ok()).toBe(true);
  let settings: Partial<Settings> = {};
  let subscriptionVerified = true;
  const started: Record<string, unknown>[] = [];
  await page.route("**/api/health", (route) =>
    route.fulfill({
      json: {
        installed: true,
        loggedIn: subscriptionVerified,
        authMethod: subscriptionVerified ? "claude.ai" : "none",
        subscriptionVerified,
        billingVerified: false,
        reason: "Fixture",
      },
    }),
  );
  await page.route("**/api/state**", async (route) => {
    const response = await route.fetch();
    const state = (await response.json()) as Snapshot;
    Object.assign(
      state.settings,
      { billingConfirmed: true, runtimeEnabled: true, paused: false },
      settings,
    );
    await route.fulfill({ response, json: state });
  });
  await page.route("**/api/action", async (route) => {
    const body = route.request().postDataJSON();
    if (body.type !== "workflow.start") return route.continue();
    started.push(body.payload);
    await route.fulfill({ json: { ok: true, result: { id: "fixture-run" } } });
  });
  const open = async () => {
    await page.goto("/workflows");
    await page
      .getByRole("button", { name: /^Open .* in workflow studio$/ })
      .first()
      .click();
    await page.getByRole("checkbox", { name: "Simulated execution" }).uncheck();
  };
  const button = page.getByRole("button", { name: "Start Claude run" });

  await open();
  await expect(button).toBeEnabled();
  await button.click();
  await expect(page.getByText(/Claude execution queued/)).toBeVisible();
  expect(started).toHaveLength(1);
  expect(started[0]).toMatchObject({ simulated: false });

  for (const [change, signedIn, reason] of [
    [{ billingConfirmed: false }, true, /auto-reload/],
    [{ runtimeEnabled: false }, true, /execution is off/],
    [{ paused: true }, true, /paused/],
    [{ emergencyStop: true }, true, /emergency stop/],
    [{}, false, /subscription/],
  ] as const) {
    settings = change;
    subscriptionVerified = signedIn;
    await open();
    await expect(
      page.getByRole("region", { name: "Workflow Studio" }).getByText(reason),
    ).toBeVisible();
    await expect(button).toBeDisabled();
    await page.getByRole("checkbox", { name: "Simulated execution" }).check();
    await expect(
      page.getByRole("button", { name: "Run simulation" }),
    ).toBeEnabled();
  }
  expect(started).toHaveLength(1);
});

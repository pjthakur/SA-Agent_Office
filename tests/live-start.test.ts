import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { RuntimeHealth, Settings } from "../src/lib/contracts";

// The sign-in probe is mocked: no Claude process starts and no request is sent.
const mocks = vi.hoisted(() => ({ health: vi.fn() }));
vi.mock("../src/lib/runtime", () => ({ getRuntimeHealth: mocks.health }));

let api: typeof import("../src/app/api/[...path]/route");
let auth: typeof import("../src/lib/auth");
let engine: typeof import("../src/lib/engine");
let store: typeof import("../src/lib/store");
let seed: typeof import("../src/lib/seed");
let directory: string;
const base = "http://127.0.0.1:3000";

// Billing stays unverified here because the CLI can never attest it.
const signedIn: RuntimeHealth = {
  installed: true,
  loggedIn: true,
  authMethod: "claude.ai",
  subscriptionVerified: true,
  billingVerified: false,
  reason: "Fixture",
};
const signedOut = { ...signedIn, loggedIn: false, subscriptionVerified: false };
const configure = (changes: Partial<Settings>) =>
  store.mutateState((s) => void Object.assign(s.settings, changes));
const headers = () => ({
  host: "127.0.0.1:3000",
  origin: base,
  "content-type": "application/json",
  cookie: auth.createSessionCookie().split(";")[0],
});
async function start(payload: Record<string, unknown> = {}) {
  const response = await api.POST(
    new Request(base + "/api/action", {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        type: "workflow.start",
        payload: { id: "quality-pipeline", simulated: false, ...payload },
      }),
    }),
  );
  return { status: response.status, body: await response.json() };
}

beforeAll(async () => {
  directory = mkdtempSync(join(tmpdir(), "sa-live-start-"));
  process.env.SA_DATA_DIR = join(directory, "data");
  process.env.SA_WORKSPACE_DIR = join(directory, "workspaces");
  store = await import("../src/lib/store");
  seed = await import("../src/lib/seed");
  engine = await import("../src/lib/engine");
  auth = await import("../src/lib/auth");
  api = await import("../src/app/api/[...path]/route");
});
beforeEach(() => {
  mocks.health.mockReset().mockResolvedValue(signedIn);
  store.mutateState((s) => void Object.assign(s, seed.makeSeed()));
  configure({
    billingConfirmed: true,
    runtimeEnabled: true,
    paused: false,
    emergencyStop: false,
    workerHeartbeat: new Date().toISOString(),
  });
});
afterAll(() => {
  store.closeStore();
  rmSync(directory, { recursive: true, force: true });
});

describe("starting a genuine Claude workflow", () => {
  it("creates the run on founder attestation without claiming billing was verified", async () => {
    const { status, body } = await start();
    expect(status).toBe(200);
    expect(body.result).toMatchObject({ simulated: false, status: "running" });
    expect(mocks.health).toHaveBeenCalledTimes(1);
    expect(store.readState().runs).toHaveLength(1);
  });

  it.each<[string, Partial<Settings>, RegExp]>([
    ["billing is not attested", { billingConfirmed: false }, /auto-reload/],
    ["execution is disabled", { runtimeEnabled: false }, /execution is off/],
    ["the queue is paused", { paused: true }, /paused/],
    ["emergency stop is active", { emergencyStop: true }, /emergency stop/],
    ["no worker has reported", { workerHeartbeat: undefined }, /worker/],
    ["the heartbeat is unreadable", { workerHeartbeat: "unknown" }, /worker/],
    [
      "the worker went quiet",
      { workerHeartbeat: new Date(Date.now() - 60000).toISOString() },
      /worker/,
    ],
  ])("creates nothing when %s", async (_case, changes, message) => {
    configure(changes);
    const { status, body } = await start();
    expect(status).toBe(400);
    expect(body.error).toMatch(message);
    expect(store.readState().runs).toEqual([]);
  });

  it("checks sign-in afresh instead of trusting the cached status or the caller", async () => {
    const cached = await api.GET(
      new Request(base + "/api/health", { headers: headers() }),
      { params: Promise.resolve({ path: ["health"] }) },
    );
    expect((await cached.json()).subscriptionVerified).toBe(true);
    mocks.health.mockResolvedValue(signedOut);
    const refused = await start();
    expect(refused.status).toBe(400);
    expect(refused.body.error).toMatch(/subscription/);
    expect((await start({ subscriptionVerified: true })).status).toBe(400);
    mocks.health.mockRejectedValue(new Error("Probe failed"));
    expect((await start()).status).not.toBe(200);
    // Direct engine callers are refused too unless they supply a passed check.
    expect(() =>
      engine.startWorkflow("quality-pipeline", { simulated: false }),
    ).toThrow(/subscription/);
    expect(store.readState().runs).toEqual([]);
  });

  it("honours a setting revoked while the sign-in check is running", async () => {
    mocks.health.mockImplementation(async () => {
      configure({ billingConfirmed: false, runtimeEnabled: false });
      return signedIn;
    });
    expect((await start()).status).toBe(400);
    expect(store.readState().runs).toEqual([]);
  });

  it("starts simulations with no Claude prerequisite and no sign-in check", async () => {
    configure({
      billingConfirmed: false,
      runtimeEnabled: false,
      paused: true,
      workerHeartbeat: undefined,
    });
    const { status, body } = await start({ simulated: true });
    expect(status).toBe(200);
    expect(body.result.simulated).toBe(true);
    expect(mocks.health).not.toHaveBeenCalled();
  });
});

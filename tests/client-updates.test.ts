import { afterEach, describe, expect, it, vi } from "vitest";
import { createCompanyStore } from "../src/lib/client";
import { makeSeed } from "../src/lib/seed";
import type { Snapshot } from "../src/lib/contracts";

const snapshot = (revision: number, workerOnline = false): Snapshot => ({
  ...makeSeed(),
  revision,
  workerOnline,
});
const response = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
afterEach(() => vi.useRealTimers());

describe("coalesced client snapshots and liveness", () => {
  it("shares simultaneous reads and uses the small workspace projection", async () => {
    const delayed = deferred<Response>();
    const request = vi.fn(() => delayed.promise);
    const client = createCompanyStore(request as typeof fetch);
    const first = client.getState().refresh();
    const second = client.getState().refresh();
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith("/api/state?view=workspace", {
      cache: "no-store",
    });
    delayed.resolve(response(snapshot(1)));
    await Promise.all([first, second]);
    expect(client.getState().data?.revision).toBe(1);
  });

  it("does not fetch or replace the snapshot for an already-seen revision", async () => {
    const request = vi.fn(async () => response(snapshot(4)));
    const client = createCompanyStore(request as typeof fetch);
    await client.getState().refresh();
    const original = client.getState().data;
    await client.getState().acceptEvent({ revision: 4, workerOnline: false });
    await client.getState().refresh({ revision: 3 });
    expect(request).toHaveBeenCalledTimes(1);
    expect(client.getState().data).toBe(original);
  });

  it("applies worker offline events at the same revision without downloading records", async () => {
    const request = vi.fn(async () => response(snapshot(4, true)));
    const client = createCompanyStore(request as typeof fetch);
    await client.getState().refresh();
    const employees = client.getState().data!.employees;
    await client.getState().acceptEvent({ revision: 4, workerOnline: false });
    expect(request).toHaveBeenCalledTimes(1);
    expect(client.getState().data?.workerOnline).toBe(false);
    expect(client.getState().data?.employees).toBe(employees);
  });

  it("follows an in-flight old request after an action requires a fresh snapshot", async () => {
    const old = deferred<Response>();
    const fresh = deferred<Response>();
    const request = vi
      .fn()
      .mockReturnValueOnce(old.promise)
      .mockReturnValueOnce(fresh.promise);
    const client = createCompanyStore(request as typeof fetch);
    const first = client.getState().refresh();
    const forced = client.getState().refresh({ force: true });
    old.resolve(response(snapshot(1)));
    await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(2));
    fresh.resolve(response(snapshot(2)));
    await Promise.all([first, forced]);
    expect(client.getState().data?.revision).toBe(2);
  });

  it("catches up to an event revision that arrived while another read was pending", async () => {
    const old = deferred<Response>();
    const request = vi
      .fn()
      .mockReturnValueOnce(old.promise)
      .mockResolvedValueOnce(response(snapshot(5)));
    const client = createCompanyStore(request as typeof fetch);
    const first = client.getState().refresh();
    const event = client.getState().acceptEvent({ revision: 5 });
    old.resolve(response(snapshot(4)));
    await Promise.all([first, event]);
    expect(request).toHaveBeenCalledTimes(2);
    expect(client.getState().data?.revision).toBe(5);
  });

  it("ignores older responses rather than overwriting newer stored records", async () => {
    const client = createCompanyStore(
      vi.fn(async () => response(snapshot(1))) as typeof fetch,
    );
    client.setState({ data: snapshot(8), authenticated: true });
    await client.getState().refresh({ force: true });
    expect(client.getState().data?.revision).toBe(8);
  });

  it("does not let a delayed success undo an authentication failure from a parallel health check", async () => {
    const state = deferred<Response>();
    const request = vi.fn((url: RequestInfo | URL) =>
      url === "/api/health"
        ? Promise.resolve(response({}, 401))
        : state.promise,
    );
    const client = createCompanyStore(request as typeof fetch);
    const initial = client.getState().refresh();
    await client.getState().checkHealth();
    state.resolve(response(snapshot(1)));
    await initial;
    expect(client.getState().authenticated).toBe(false);
    expect(client.getState().data).toBeNull();
  });

  it("clears old records on expiry so a restored lower revision can load after fresh sign-in", async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce(response({}, 401))
      .mockResolvedValueOnce(response(snapshot(2)));
    const client = createCompanyStore(request as typeof fetch);
    client.setState({
      data: snapshot(40),
      authenticated: true,
      health: {
        installed: true,
        loggedIn: true,
        authMethod: "claude.ai",
        subscriptionVerified: true,
        billingVerified: false,
        reason: "Fixture",
      },
    });
    await client.getState().refresh({ force: true });
    expect(client.getState().data).toBeNull();
    expect(client.getState().health).toBeNull();
    expect(client.getState().authenticated).toBe(false);
    await client.getState().refresh({ force: true });
    expect(client.getState().data?.revision).toBe(2);
    expect(client.getState().authenticated).toBe(true);
  });

  it("does not repopulate cleared health or trigger refreshes from an expired event stream", async () => {
    const delayed = deferred<Response>();
    const request = vi.fn(() => delayed.promise);
    const client = createCompanyStore(request as typeof fetch);
    client.setState({ data: snapshot(10), authenticated: true });
    const health = client.getState().checkHealth();
    client.getState().clearSession();
    delayed.resolve(response({ installed: true, loggedIn: true }));
    await health;
    await client.getState().acceptEvent({ revision: 50, workerOnline: true });
    expect(request).toHaveBeenCalledTimes(1);
    expect(client.getState().health).toBeNull();
    expect(client.getState().data).toBeNull();
  });

  it("ignores an old health rejection after a new session has loaded its records", async () => {
    const oldHealth = deferred<Response>();
    const request = vi.fn((url: RequestInfo | URL) =>
      url === "/api/health"
        ? oldHealth.promise
        : Promise.resolve(response(snapshot(2))),
    );
    const client = createCompanyStore(request as typeof fetch);
    client.setState({ data: snapshot(40), authenticated: true });
    const health = client.getState().checkHealth();
    client.getState().clearSession();
    await client.getState().refresh({ force: true });
    oldHealth.resolve(response({}, 401));
    await health;
    expect(client.getState().authenticated).toBe(true);
    expect(client.getState().data?.revision).toBe(2);
  });

  it("locally expires worker liveness even while an event connection is unavailable", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-09T08:00:00Z"));
    const data = snapshot(4, true);
    data.settings.workerHeartbeat = new Date().toISOString();
    const client = createCompanyStore(
      vi.fn(async () => response(data)) as typeof fetch,
    );
    await client.getState().refresh();
    vi.setSystemTime(Date.now() + 16000);
    client.getState().updateWorkerLiveness();
    expect(client.getState().data?.workerOnline).toBe(false);
  });

  it("merges heartbeat-only events without downloading records or regressing to delayed metadata", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-09T08:00:00Z"));
    const data = snapshot(4, true);
    data.settings.workerId = "worker-fixture";
    data.settings.workerHeartbeat = new Date(Date.now() - 12000).toISOString();
    const request = vi.fn(async () => response(data));
    const client = createCompanyStore(request as typeof fetch);
    await client.getState().refresh();
    const records = client.getState().data!.employees;
    const heartbeat = new Date(Date.now() - 1000).toISOString();
    await client.getState().acceptEvent({
      revision: 4,
      workerOnline: true,
      workerHeartbeat: heartbeat,
    });
    expect(request).toHaveBeenCalledTimes(1);
    expect(client.getState().data?.settings.workerHeartbeat).toBe(heartbeat);
    expect(client.getState().data?.employees).toBe(records);
    vi.setSystemTime(Date.now() + 5000);
    client.getState().updateWorkerLiveness();
    expect(client.getState().data?.workerOnline).toBe(true);
    await client.getState().refresh({ force: true });
    expect(client.getState().data?.settings.workerHeartbeat).toBe(heartbeat);
    expect(client.getState().data?.workerOnline).toBe(true);
  });
});

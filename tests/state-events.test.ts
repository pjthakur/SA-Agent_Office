import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { stateEventStream } from "../src/lib/state-events";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-09T08:00:00Z"));
});
afterEach(() => vi.useRealTimers());
const text = (value?: Uint8Array) => new TextDecoder().decode(value);

describe("efficient state event delivery", () => {
  it("does not re-read unchanged metadata and still reports an expired worker", async () => {
    const abort = new AbortController();
    const stamp = vi.fn(() => ({
      revision: 7,
      workerHeartbeat: new Date(Date.now()).toISOString(),
    }));
    const reader = stateEventStream(abort.signal, {
      token: () => "stable",
      stamp,
      authorized: () => true,
    }).getReader();
    expect(text((await reader.read()).value)).toContain('"workerOnline":true');
    await vi.advanceTimersByTimeAsync(16000);
    expect(stamp).toHaveBeenCalledTimes(1);
    const event = text((await reader.read()).value);
    expect(event).toContain('"revision":7');
    expect(event).toContain('"workerOnline":false');
    await reader.cancel();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("emits one update for a changed revision and keeps an idle connection alive cheaply", async () => {
    let revision = 1;
    const stamp = vi.fn(() => ({ revision }));
    const reader = stateEventStream(new AbortController().signal, {
      token: () => String(revision),
      stamp,
      authorized: () => true,
    }).getReader();
    await reader.read();
    revision = 2;
    await vi.advanceTimersByTimeAsync(2000);
    expect(text((await reader.read()).value)).toContain('"revision":2');
    await vi.advanceTimersByTimeAsync(16000);
    expect(text((await reader.read()).value)).toBe(": heartbeat\n\n");
    expect(stamp).toHaveBeenCalledTimes(2);
    await reader.cancel();
  });

  it("sends heartbeat-only metadata without claiming a business revision changed", async () => {
    let token = "1";
    let heartbeat = new Date().toISOString();
    const reader = stateEventStream(new AbortController().signal, {
      token: () => token,
      stamp: () => ({ revision: 7, workerHeartbeat: heartbeat }),
      authorized: () => true,
    }).getReader();
    await reader.read();
    await vi.advanceTimersByTimeAsync(5000);
    heartbeat = new Date().toISOString();
    token = "2";
    await vi.advanceTimersByTimeAsync(1000);
    const update = text((await reader.read()).value);
    expect(update).toContain('"revision":7');
    expect(update).toContain(`"workerHeartbeat":"${heartbeat}"`);
    expect(update).toContain('"workerOnline":true');
    await reader.cancel();
  });

  it("stops all polling when its authenticated session expires or its request aborts", async () => {
    let authorized = true;
    const abort = new AbortController();
    const token = vi.fn(() => "stable");
    const reader = stateEventStream(abort.signal, {
      token,
      stamp: () => ({ revision: 1 }),
      authorized: () => authorized,
    }).getReader();
    await reader.read();
    authorized = false;
    await vi.advanceTimersByTimeAsync(2000);
    expect((await reader.read()).done).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
    const other = new AbortController();
    const next = stateEventStream(other.signal, {
      token,
      stamp: () => ({ revision: 1 }),
      authorized: () => true,
    }).getReader();
    await next.read();
    other.abort();
    expect((await next.read()).done).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });
});

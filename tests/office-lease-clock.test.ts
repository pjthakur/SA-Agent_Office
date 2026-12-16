import { afterEach, describe, expect, it, vi } from "vitest";
import type { Task } from "../src/lib/contracts";
import {
  nearestWorkingLease,
  watchOfficeLeases,
} from "../src/components/office/use-office-lease-clock";

const task = (expires: number, patch: Partial<Task> = {}): Task =>
  ({
    id: `fixture-${expires}`,
    title: "SIMULATED lease-clock fixture",
    status: "working",
    simulated: true,
    leaseOwner: "fixture-worker",
    leaseExpiresAt: new Date(expires).toISOString(),
    ...patch,
  }) as Task;
class Visibility extends EventTarget {
  hidden = false;
}
afterEach(() => {
  vi.useRealTimers();
});

describe("finite office lease refresh", () => {
  it("finds the nearest valid future working lease and ignores finished or malformed records", () => {
    expect(
      nearestWorkingLease(
        [
          task(2000),
          task(1000),
          task(500, { status: "completed" }),
          task(100, { leaseOwner: undefined }),
          task(100, { leaseExpiresAt: "invalid" }),
        ],
        500,
      ),
    ).toBe(1000);
    expect(
      nearestWorkingLease(
        [task(400), task(1000, { status: "cancelled" })],
        500,
      ),
    ).toBeUndefined();
  });
  it("keeps one nearest-expiry timeout and stops after the final lease instead of polling", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    const visibility = new Visibility(),
      refresh = vi.fn();
    const cleanup = watchOfficeLeases(
      [task(1000), task(4000)],
      refresh,
      visibility,
    );
    expect(vi.getTimerCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(999);
    expect(refresh).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(3000);
    expect(refresh).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(60000);
    expect(refresh).toHaveBeenCalledTimes(2);
    visibility.dispatchEvent(new Event("visibilitychange"));
    expect(refresh).toHaveBeenCalledTimes(2);
    cleanup();
  });
  it("cancels while hidden and refreshes expired evidence immediately on visibility restoration", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    const visibility = new Visibility(),
      refresh = vi.fn();
    const cleanup = watchOfficeLeases(
      [task(1000), task(4000)],
      refresh,
      visibility,
    );
    visibility.hidden = true;
    visibility.dispatchEvent(new Event("visibilitychange"));
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(2000);
    expect(refresh).not.toHaveBeenCalled();
    visibility.hidden = false;
    visibility.dispatchEvent(new Event("visibilitychange"));
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(2000);
    expect(refresh).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
    cleanup();
  });
  it("creates no timer or listener for idle/expired history and cancels all pending work on cleanup", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(1000);
    const visibility = new Visibility(),
      refresh = vi.fn(),
      listener = vi.spyOn(visibility, "addEventListener");
    watchOfficeLeases(
      [task(500), task(2000, { status: "completed" })],
      refresh,
      visibility,
    )();
    expect(listener).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    const cleanup = watchOfficeLeases([task(2000)], refresh, visibility);
    cleanup();
    visibility.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(10000);
    expect(refresh).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});

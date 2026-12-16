import { describe, expect, it } from "vitest";
import type { Event, Snapshot, Task } from "../src/lib/contracts";
import { makeSeed } from "../src/lib/seed";
import { stopState } from "../src/lib/stop-state";

const at = (seconds: number) =>
  new Date(Date.UTC(2026, 11, 9, 10, 0, seconds)).toISOString();
const event = (type: string, message: string, seconds: number): Event => ({
  id: `${type}-${seconds}`,
  type,
  message,
  timestamp: at(seconds),
});
const cancelled = event(
  "task.cancelled",
  "Emergency stop requested; worker must terminate the active process.",
  10,
);

function stopped(patch: Partial<Snapshot> = {}, heartbeat?: number): Snapshot {
  const seed = makeSeed();
  return {
    ...seed,
    workerOnline: true,
    tasks: [],
    events: [
      event(
        "settings.updated",
        "Company controls updated: emergencyStop, paused, runtimeEnabled.",
        10,
      ),
      cancelled,
    ],
    ...patch,
    settings: {
      ...seed.settings,
      emergencyStop: true,
      workerHeartbeat: heartbeat === undefined ? undefined : at(heartbeat),
    },
  };
}

describe("emergency stop state", () => {
  it("is clear until the server records a stop", () => {
    expect(stopState({ ...makeSeed(), workerOnline: true }).phase).toBe(
      "clear",
    );
  });

  it("waits while the last heartbeat is older than the stop", () => {
    const state = stopState(stopped({}, 8));
    expect(state.phase).toBe("waiting");
    expect(state.detail).toContain("1 running assignment was cancelled.");
    expect(state.detail).toContain("not confirmed");
  });

  it("confirms only after the worker writes a later heartbeat", () => {
    expect(stopState(stopped({}, 16)).phase).toBe("received");
  });

  it("does not confirm while a record still says working", () => {
    const tasks = [{ status: "working" } as Task];
    expect(stopState(stopped({ tasks }, 16)).phase).toBe("waiting");
  });

  it("never claims processes ended when the worker is offline", () => {
    const state = stopState(stopped({ workerOnline: false }, 8));
    expect(state.phase).toBe("unconfirmed");
    expect(state.detail).toContain("cannot confirm that every process ended");
  });

  it("does not confirm when the stop event is no longer kept", () => {
    expect(stopState(stopped({ events: [] }, 16)).phase).toBe("waiting");
  });
});

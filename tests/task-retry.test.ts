import { expect, test } from "vitest";
import { retryBlock } from "../src/lib/task-retry";

const task = {
  id: "t1",
  runId: "r1",
  employeeId: "e1",
  status: "failed",
  attempts: 1,
  maxAttempts: 2,
  context: { permissions: ["text_output"] },
};
const records = (change: object = {}) =>
  ({
    employees: [
      { id: "e1", name: "Asha", status: "ready", permissions: ["text_output"] },
    ],
    runs: [{ id: "r1", status: "failed", brief: {} }],
    artifacts: [{ id: "f1", employeeId: "e1" }],
    settings: { emergencyStop: false },
    ...change,
  }) as never;

test("offers a retry only where the engine would accept it", () => {
  expect(retryBlock(records(), task as never)).toBeUndefined();
  const refused: [object, object, string][] = [
    [{ runs: [{ id: "r1", status: "completed" }] }, {}, "ended"],
    [{}, { attempts: 2 }, "limit"],
    [{ employees: [] }, {}, "no longer in the company"],
    [
      {
        employees: [
          { id: "e1", name: "Asha", status: "paused", permissions: [] },
        ],
      },
      {},
      "not ready",
    ],
    [{ settings: { emergencyStop: true } }, {}, "emergency stop"],
    [{}, { context: { permissions: ["web"] } }, "permission"],
    [{ artifacts: [] }, { failedCheck: { artifactId: "f1" } }, "missing"],
  ];
  for (const [change, extra, reason] of refused)
    expect(retryBlock(records(change), { ...task, ...extra } as never)).toMatch(
      reason,
    );
});

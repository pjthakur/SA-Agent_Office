import { describe, expect, it } from "vitest";
import { workerSeats, workerSeatSummary } from "../src/lib/roster";
import { makeSeed } from "../src/lib/seed";

describe("worker seats", () => {
  it("counts active workers against the goal and leaves executives out", () => {
    const { employees } = makeSeed();
    expect(workerSeats(employees)).toEqual({
      onRoster: 10,
      active: 10,
      goal: 10,
      overGoal: 0,
      open: 0,
    });
    expect(workerSeatSummary(workerSeats(employees))).toBe(
      "10 active employees, goal 10",
    );
  });

  it("frees a seat when someone is paused or archived, without dropping a paused person", () => {
    const { employees } = makeSeed();
    const workers = employees.filter((e) => e.kind === "claude");
    workers[0].status = "paused";
    workers[1].status = "archived";
    const seats = workerSeats(employees);
    expect(seats).toMatchObject({
      onRoster: 9,
      active: 8,
      overGoal: 0,
      open: 2,
    });
    expect(workerSeatSummary(seats)).toBe(
      "8 active employees, goal 10 (2 open)",
    );
    workers[2].status = "suspended";
    expect(workerSeatSummary(workerSeats(employees))).toBe(
      "7 active employees, goal 10 (3 open)",
    );
    expect(employees).toHaveLength(12);
  });

  it("says so when hiring goes past the goal", () => {
    const { employees } = makeSeed();
    const extra = {
      ...employees.find((e) => e.kind === "claude")!,
      id: "extra",
    };
    expect(workerSeatSummary(workerSeats([...employees, extra]))).toBe(
      "11 active employees, goal 10 (1 over)",
    );
  });
});

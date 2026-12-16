import { describe, expect, it } from "vitest";
import { departmentCounts } from "../src/components/dashboard/team-distribution";
import { makeSeed } from "../src/lib/seed";

describe("department links on the company overview", () => {
  it("excludes executives and archived employees but retains paused colleagues", () => {
    const seed = makeSeed();
    const staff = seed.employees.filter((entry) => entry.kind === "claude");
    staff[0].status = "archived";
    staff[1].status = "paused";
    const groups = departmentCounts(seed);
    expect(groups.reduce((n, group) => n + group.count, 0)).toBe(9);
    expect(groups.every((group) => group.count > 0)).toBe(true);
  });
  it("encodes a department ID once and avoids a stale filter for missing departments", () => {
    const seed = makeSeed();
    const people = seed.employees
      .filter((entry) => entry.kind === "claude")
      .slice(0, 2);
    const team = {
      ...seed.departments[0],
      id: "a/b & c",
      name: "Simulated team",
    };
    people[0].departmentId = team.id;
    people[1].departmentId = "missing";
    const groups = departmentCounts({ employees: people, departments: [team] });
    expect(groups).toEqual([
      {
        count: 1,
        label: "Simulated team",
        href: "/employees?department=a%2Fb%20%26%20c",
      },
      { count: 1, label: "Unassigned", href: "/employees" },
    ]);
  });
});

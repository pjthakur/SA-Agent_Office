import React from "react";
import {
  deskRoomId,
  officeDepth,
  officeRooms,
  positions,
} from "../src/components/office/office-rooms";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { Snapshot } from "../src/lib/contracts";
import { makeSeed } from "../src/lib/seed";
import {
  buildOfficeFloors,
  defaultOfficeFloor,
  findEmployeeFloor,
  officeFloorHref,
  resolveOfficeFloor,
} from "../src/components/office/office-floors";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));
vi.mock("next/dynamic", () => ({
  default: () =>
    function CanvasPlaceholder(props: {
      employees?: { id: string }[];
      floor?: { id: string };
      tasks?: { id: string }[];
    }) {
      return (
        <div
          data-testid="floor-canvas-placeholder"
          data-selected-floor={props.floor?.id}
          data-floor-people={props.employees
            ?.map((employee) => employee.id)
            .join(",")}
          data-floor-task-count={props.tasks?.length}
        />
      );
    },
}));

import OfficeWorkspace from "../src/components/office/office-workspace";

describe("derived office floor membership and saved seats", () => {
  it("partitions the actual company records into four stable populated floors", () => {
    const seed = makeSeed();
    const floors = buildOfficeFloors(seed.employees, seed.departments);
    expect(
      floors.map(({ id, number, employees }) => ({
        id,
        number,
        count: employees.length,
      })),
    ).toEqual([
      { id: "studio", number: 1, count: 4 },
      { id: "engineering", number: 2, count: 2 },
      { id: "lab", number: 3, count: 4 },
      { id: "executive", number: 4, count: 2 },
    ]);
    const ids = floors.flatMap((floor) =>
      floor.employees.map((employee) => employee.id),
    );
    expect(new Set(ids).size).toBe(12);
    expect(ids.sort()).toEqual(
      seed.employees.map((employee) => employee.id).sort(),
    );
    expect(
      floors
        .find((floor) => floor.id === "executive")
        ?.employees.map((employee) => employee.id),
    ).toEqual(["founder", "coo"]);
    expect(findEmployeeFloor(floors, "alex")?.id).toBe("engineering");
    expect(findEmployeeFloor(floors, "sarah")?.id).toBe("lab");
  });

  it("preserves modern employee objects and every persisted global workstation coordinate", () => {
    const seed = makeSeed();
    const employee = seed.employees.find((record) => record.id === "alex")!;
    employee.workstation = { x: 900, y: 1700 };
    const before = JSON.stringify(seed.employees);
    const floors = buildOfficeFloors(seed.employees, seed.departments);
    const rendered = findEmployeeFloor(floors, employee.id)!.employees.find(
      (record) => record.id === employee.id,
    )!;
    expect(rendered).toBe(employee);
    expect(rendered.workstation).toBe(employee.workstation);
    expect(rendered.workstation).toEqual({ x: 900, y: 1700 });
    expect(JSON.stringify(seed.employees)).toBe(before);
  });

  it("resolves legacy logical slots against global ordering before splitting floors", () => {
    const seed = makeSeed();
    for (const employee of seed.employees)
      employee.workstation = { x: 0, y: 0 };
    const before = JSON.stringify(seed.employees);
    const floors = buildOfficeFloors(seed.employees, seed.departments);
    const alex = findEmployeeFloor(floors, "alex")!.employees.find(
      (employee) => employee.id === "alex",
    )!;
    const neha = findEmployeeFloor(floors, "neha")!.employees.find(
      (employee) => employee.id === "neha",
    )!;
    expect(alex.workstation).toEqual({ x: 745, y: 340 });
    expect(neha.workstation).toEqual({ x: 115, y: 515 });
    expect(JSON.stringify(seed.employees)).toBe(before);
  });

  it("omits archived employees while keeping paused and suspended people on their own floor", () => {
    const seed = makeSeed();
    seed.employees.find((employee) => employee.id === "alex")!.status =
      "archived";
    seed.employees.find((employee) => employee.id === "priya")!.status =
      "paused";
    seed.employees.find((employee) => employee.id === "maya")!.status =
      "suspended";
    const floors = buildOfficeFloors(seed.employees, seed.departments);
    expect(findEmployeeFloor(floors, "alex")).toBeUndefined();
    expect(findEmployeeFloor(floors, "priya")?.id).toBe("engineering");
    expect(findEmployeeFloor(floors, "maya")?.id).toBe("lab");
    expect(floors.flatMap((floor) => floor.employees)).toHaveLength(11);
  });

  it("automatically places a newly created department without changing existing floor IDs", () => {
    const seed = makeSeed();
    const template = seed.employees.find((employee) => employee.id === "neha")!;
    seed.departments.push({
      id: "custom-evaluation",
      name: "Agent Evaluation",
      description: "Evaluation specialists",
      color: "#438888",
    });
    seed.employees.push({
      ...template,
      id: "new-specialist",
      name: "Riya Kapoor",
      departmentId: "custom-evaluation",
      workstation: { x: 340, y: 890 },
    });
    const floors = buildOfficeFloors(seed.employees, seed.departments);
    expect(floors.map((floor) => floor.id)).toEqual([
      "studio",
      "engineering",
      "lab",
      "executive",
    ]);
    expect(findEmployeeFloor(floors, "new-specialist")?.id).toBe("lab");
    expect(
      findEmployeeFloor(floors, "new-specialist")?.departmentIds,
    ).toContain("custom-evaluation");
    seed.departments.push({
      id: "custom-client-success",
      name: "Client Success",
      description: "New company function",
      color: "#438888",
    });
    seed.employees[seed.employees.length - 1].departmentId =
      "custom-client-success";
    expect(
      findEmployeeFloor(
        buildOfficeFloors(seed.employees, seed.departments),
        "new-specialist",
      )?.id,
    ).toBe("studio");
  });

  it("moves a transferred employee's floor view while retaining their global seat and version history", () => {
    const seed = makeSeed();
    const alex = seed.employees.find((employee) => employee.id === "alex")!;
    const before = {
      workstation: { ...alex.workstation },
      version: alex.version,
      history: structuredClone(alex.history),
    };
    alex.departmentId = "research";
    const floor = findEmployeeFloor(
      buildOfficeFloors(seed.employees, seed.departments),
      "alex",
    );
    expect(floor?.id).toBe("lab");
    expect(alex.workstation).toEqual(before.workstation);
    expect(alex.version).toBe(before.version);
    expect(alex.history).toEqual(before.history);
  });

  it("prefers a valid explicit floor query over remembered state and safely resolves missing floors", () => {
    const seed = makeSeed();
    const floors = buildOfficeFloors(seed.employees, seed.departments);
    expect(defaultOfficeFloor(floors)?.id).toBe("studio");
    expect(resolveOfficeFloor(floors, "lab", "engineering")?.id).toBe("lab");
    expect(resolveOfficeFloor(floors, "missing", "engineering")?.id).toBe(
      "engineering",
    );
    expect(resolveOfficeFloor(floors, "missing", "also-missing")?.id).toBe(
      "studio",
    );
    expect(findEmployeeFloor(floors, "unknown")).toBeUndefined();
  });

  it("uses the real executive floor when no staff remain and creates no phantom people for empty input", () => {
    const seed = makeSeed();
    const floors = buildOfficeFloors(
      seed.employees.filter((employee) => employee.kind !== "claude"),
      seed.departments,
    );
    expect(floors).toHaveLength(1);
    expect(defaultOfficeFloor(floors)?.id).toBe("executive");
    expect(buildOfficeFloors([], seed.departments)).toEqual([]);
    expect(defaultOfficeFloor([])).toBeUndefined();
    expect(resolveOfficeFloor([], "lab")).toBeUndefined();
  });

  it("builds safe floor-preserving links for office and arrangement views", () => {
    expect(officeFloorHref("/office", "lab")).toBe("/office?floor=lab");
    expect(officeFloorHref("/office/editor", "engineering")).toBe(
      "/office/editor?floor=engineering",
    );
    expect(officeFloorHref("/office", "custom & name")).toBe(
      "/office?floor=custom%20%26%20name",
    );
    expect(officeFloorHref("/office")).toBe("/office");
  });
});

describe("multi-floor workspace management content", () => {
  const render = (data: Snapshot, editing = false) =>
    renderToStaticMarkup(
      <OfficeWorkspace
        data={data}
        editing={editing}
        onMove={vi.fn()}
        onOpenProfile={vi.fn()}
      />,
    );
  it("offers keyboard floor navigation and discoverable room buttons with the actual canvas subset", () => {
    const data = { ...makeSeed(), workerOnline: false };
    const before = JSON.stringify(data);
    const html = render(data);
    expect(html).toContain('aria-label="Office floor"');
    expect(html).toContain('aria-label="Office floors"');
    expect(html).toContain('data-floor-id="studio"');
    expect(html).toContain('aria-label="Interactive floor plan"');
    expect(html).toContain("Room directory");
    expect(html).toContain('data-floor-people="aarav,james,sofia,oliver"');
    expect(html).toContain(
      'aria-label="Go to floor 3: Research &amp; data lab"',
    );
    expect(html).toContain('href="/office/editor?floor=studio"');
    expect(html).toContain("Preview activity");
    expect(html.match(/aria-label="Focus on /g)).toHaveLength(12);
    expect(JSON.stringify(data)).toBe(before);
  });

  it("keeps the arrangement return link on the selected floor without modifying employee records", () => {
    const data = { ...makeSeed(), workerOnline: false };
    const html = render(data, true);
    expect(html).toContain("Arrange workstations");
    expect(html).toContain('data-floor-people="aarav,james,sofia,oliver"');
    expect(html).toContain('href="/office?floor=studio"');
    expect(html).toContain("Finish arranging");
  });

  it("shows an honest empty building without inventing executive or employee floor records", () => {
    const data = { ...makeSeed(), employees: [], workerOnline: false };
    const html = render(data);
    expect(html).toContain("No active office floors");
    expect(html).not.toContain('aria-label="Office floor"');
    expect(html).not.toContain('aria-label="Focus on ');
  });
});

describe("room directory geometry", () => {
  it("groups each desk by the same floor coordinates and rooms used by the renderer", () => {
    const seed = makeSeed();
    const floors = buildOfficeFloors(seed.employees, seed.departments);
    const executive = floors.find((floor) => floor.id === "executive")!;
    const desks = positions(executive.employees);
    const rooms = officeRooms(executive.kind, officeDepth(desks));
    expect(
      desks.map((desk) => [desk.employee.kind, deskRoomId(rooms, desk)]),
    ).toEqual([
      ["human", "west"],
      ["dot", "center"],
    ]);
    expect(deskRoomId(rooms, { x: 910, y: 110 })).toBe("east");
    expect(deskRoomId(rooms, { x: 1080, y: 810 })).toBe("commons");
    expect(deskRoomId(rooms, { x: 65, y: 265 })).toBe("desks");
    const extended = officeRooms("studio", officeDepth([{ y: 1500 }]));
    expect(extended.find((room) => room.id === "commons")!.y).toBeGreaterThan(
      1500,
    );
    expect(deskRoomId(extended, { x: 640, y: 1500 })).toBe("desks");
  });
});

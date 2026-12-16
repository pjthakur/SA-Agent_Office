import type { Employee } from "@/lib/contracts";
import type { OfficeFloorKind } from "./office-floors";

export interface OfficeRoom {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  depth: number;
  sign: { x: number; y: number; z?: number };
}

const rearRoomNames: Record<
  OfficeFloorKind,
  readonly [string, string, string]
> = {
  executive: ["Founder's suite", "Kuchu Puchu, COO", "Executive boardroom"],
  lab: ["Validation lab", "Data studio", "Research room"],
  engineering: ["Equipment racks", "Systems bench", "Build room"],
  studio: ["Material library", "Design studio", "Creative review"],
};

export function officeRooms(
  kind: OfficeFloorKind,
  depth: number,
): OfficeRoom[] {
  const [west, center, east] = rearRoomNames[kind];
  return [
    {
      id: "west",
      name: west,
      x: 37,
      y: 43,
      width: 260,
      depth: 179,
      // The executive suites have seated portraits, so label those rooms in
      // the aisle instead of on the glass behind their nameplates.
      sign: {
        x: 161,
        y: kind === "executive" ? 258 : 239,
        z: kind === "executive" ? 0 : 45,
      },
    },
    {
      id: "center",
      name: center,
      x: 349,
      y: 43,
      width: 260,
      depth: 179,
      sign: {
        x: 470,
        y: kind === "executive" ? 258 : 239,
        z: kind === "executive" ? 0 : 45,
      },
    },
    {
      id: "east",
      name: east,
      x: 719,
      y: 38,
      width: 413,
      depth: 191,
      sign: { x: 912, y: 239, z: 52 },
    },
    {
      id: "desks",
      name: "Open workspace",
      x: 42,
      y: 280,
      width: 1098,
      depth: depth - 520,
      sign: { x: 581, y: depth - 189 },
    },
    {
      id: "commons",
      name: "The commons",
      x: 42,
      y: depth - 168,
      width: 1098,
      depth: 168,
      sign: { x: 948, y: depth - 53 },
    },
  ];
}

export function officeDepth(spots: readonly { y: number }[]) {
  return spots.reduce((depth, spot) => Math.max(depth, spot.y + 180), 860);
}

export function deskRoomId(
  rooms: readonly OfficeRoom[],
  point: { x: number; y: number },
) {
  // Aisles and the carpeted desks share the open workspace.
  return (
    rooms.find(
      (room) =>
        room.id !== "desks" &&
        point.x >= room.x &&
        point.x <= room.x + room.width &&
        point.y >= room.y &&
        point.y <= room.y + room.depth,
    )?.id ?? "desks"
  );
}

export function positions(employees: readonly Employee[]) {
  let i = 0;
  return employees
    .filter((e) => e.status !== "archived")
    .map((e) => {
      let point: { x: number; y: number };
      if (e.kind === "human") point = { x: 165, y: 105 };
      else if (e.kind === "dot") point = { x: 465, y: 105 };
      else {
        const index = i++;
        point = {
          x: 115 + (index % 5) * 210,
          y: 340 + Math.floor(index / 5) * 175,
        };
      }
      // Seed coordinates are logical slots. Edited coordinates are world units.
      if (e.workstation.x > 35 || e.workstation.y > 35)
        point = {
          x: Math.min(1130, Math.max(65, e.workstation.x)),
          y: Math.max(65, e.workstation.y),
        };
      return { employee: e, ...point };
    });
}

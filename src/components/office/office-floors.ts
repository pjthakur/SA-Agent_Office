import type { Department, Employee } from "../../lib/contracts";

export type OfficeFloorKind = "executive" | "lab" | "engineering" | "studio";
export interface OfficeFloor {
  id: string;
  name: string;
  number: number;
  kind: OfficeFloorKind;
  employees: Employee[];
  departmentIds: string[];
}

const floorDefinitions: readonly Omit<
  OfficeFloor,
  "employees" | "departmentIds"
>[] = [
  { id: "studio", name: "Company studio", number: 1, kind: "studio" },
  {
    id: "engineering",
    name: "Engineering studio",
    number: 2,
    kind: "engineering",
  },
  { id: "lab", name: "Research & data lab", number: 3, kind: "lab" },
  {
    id: "executive",
    name: "Executive & boardroom",
    number: 4,
    kind: "executive",
  },
];

function departmentFloor(
  department: Department | undefined,
): Exclude<OfficeFloorKind, "executive"> {
  const label =
    `${department?.id || ""} ${department?.name || ""}`.toLocaleLowerCase();
  if (
    /\b(research|intelligence|data|synthetic|annotation|quality|evaluation|science|scientific|lab|benchmark)\b/.test(
      label,
    )
  )
    return "lab";
  if (
    /\b(engineering|automation|software|developer|development|technology|technical|infrastructure|robotics)\b/.test(
      label,
    )
  )
    return "engineering";
  return "studio";
}

/**
 * Floors are views over company records, never new employee identities or role
 * assignments. Department transfers change the view without rewriting desks.
 */
export function buildOfficeFloors(
  employees: readonly Employee[],
  departments: readonly Department[],
): OfficeFloor[] {
  const departmentById = new Map(
    departments.map((department) => [department.id, department]),
  );
  const grouped = new Map<OfficeFloorKind, Employee[]>();
  let workerIndex = 0;
  for (const employee of employees) {
    if (employee.status === "archived") continue;
    const index = employee.kind === "claude" ? workerIndex++ : 0;
    const kind =
      employee.kind === "claude"
        ? departmentFloor(departmentById.get(employee.departmentId))
        : "executive";
    let floorEmployee = employee;
    // Older records may contain logical slots rather than explicit world units.
    // Resolve them using the original global ordering before filtering floors,
    // so the renderer cannot silently renumber a desk in the local subset.
    if (employee.workstation.x <= 35 && employee.workstation.y <= 35) {
      const workstation =
        employee.kind === "human"
          ? { x: 165, y: 105 }
          : employee.kind === "dot"
            ? { x: 465, y: 105 }
            : {
                x: 115 + (index % 5) * 210,
                y: 340 + Math.floor(index / 5) * 175,
              };
      floorEmployee = { ...employee, workstation };
    }
    const people = grouped.get(kind);
    if (people) people.push(floorEmployee);
    else grouped.set(kind, [floorEmployee]);
  }
  return floorDefinitions.flatMap((definition) => {
    const people = grouped.get(definition.kind);
    if (!people?.length) return [];
    return [
      {
        ...definition,
        employees: people,
        departmentIds: [
          ...new Set(people.map((employee) => employee.departmentId)),
        ].sort(),
      },
    ];
  });
}

export function defaultOfficeFloor(
  floors: readonly OfficeFloor[],
): OfficeFloor | undefined {
  return (
    floors.find((floor) =>
      floor.employees.some((employee) => employee.kind === "claude"),
    ) || floors[0]
  );
}

export function resolveOfficeFloor(
  floors: readonly OfficeFloor[],
  requestedId?: string | null,
  rememberedId?: string | null,
): OfficeFloor | undefined {
  return (
    floors.find((floor) => floor.id === requestedId) ||
    floors.find((floor) => floor.id === rememberedId) ||
    defaultOfficeFloor(floors)
  );
}

export function findEmployeeFloor(
  floors: readonly OfficeFloor[],
  employeeId: string,
): OfficeFloor | undefined {
  return floors.find((floor) =>
    floor.employees.some((employee) => employee.id === employeeId),
  );
}

export function officeFloorHref(
  path: "/office" | "/office/editor",
  floorId?: string,
  deskId?: string,
): string {
  if (!floorId) return path;
  const floorHref = `${path}?floor=${encodeURIComponent(floorId)}`;
  return deskId ? `${floorHref}&desk=${encodeURIComponent(deskId)}` : floorHref;
}

"use client";
import { useState } from "react";
import Link from "next/link";
import { LockKeyhole, Plus, Shield } from "lucide-react";
import type { Perform } from "@/lib/client";
import type { Department, Employee, Snapshot } from "@/lib/contracts";
import { plural } from "@/lib/format";
import { recordHref } from "@/lib/workspace-search";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader, Panel } from "../common/layout";
import { Segmented } from "../common/segmented";
import { RecordStatus } from "../common/status";
import DepartmentAdministration from "./department-administration";
import { DepartmentMark, TeamPortrait } from "./department-identity";

export default function Organization({
  data,
  onCreate,
  perform,
}: {
  data: Snapshot;
  onCreate: () => void;
  perform: Perform;
}) {
  const [grouping, setGrouping] = useState<"department" | "manager">(
    "department",
  );
  const executives = data.employees.filter(
    (person) => person.kind !== "claude",
  );
  const departments = data.departments.filter((item) => !item.archived);
  const teams = new Map(departments.map((team) => [team.id, team]));
  const people = new Map(data.employees.map((person) => [person.id, person]));
  const groups = new Map<string, Employee[]>();
  for (const person of data.employees) {
    if (person.status === "archived") continue;
    if (grouping === "department" && person.kind !== "claude") continue;
    if (grouping === "manager" && !person.managerId) continue;
    const id = grouping === "manager" ? person.managerId : person.departmentId;
    const group = groups.get(id);
    if (group) group.push(person);
    else groups.set(id, [person]);
  }
  const byDepartment = departments
    .filter((team) => team.id !== "executive" || groups.has(team.id))
    .sort((a, b) => Number(groups.has(b.id)) - Number(groups.has(a.id)));
  return (
    <>
      <PageHeader
        title="Organization"
        description="Explore teams by department or manager. Edit reporting lines in each employee’s configuration."
      >
        <DepartmentAdministration data={data} perform={perform} />
        <Button onClick={onCreate}>
          <Plus /> New department
        </Button>
      </PageHeader>
      <Panel title="Executive team" className="mb-5">
        <ul className="grid sm:grid-cols-2 sm:divide-x max-sm:divide-y">
          {executives.map((person) => (
            <li key={person.id} className="min-w-0">
              <Link
                href={
                  person.kind === "dot"
                    ? "/coo"
                    : recordHref("person", person.id)
                }
                className="flex h-full items-center gap-4 px-4 py-5 transition-colors hover:bg-muted/60 focus-visible:-outline-offset-2"
              >
                <TeamPortrait
                  employee={person}
                  team={teams.get(person.departmentId)}
                  className="size-16 sm:size-20"
                />
                <div className="min-w-0 flex-1 wrap-anywhere">
                  <p className="text-lg font-semibold tracking-tight">
                    {person.name}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {person.designation}
                  </p>
                  <Badge
                    variant="outline"
                    className="mt-2 h-auto whitespace-normal"
                  >
                    {person.kind === "dot" ? <LockKeyhole /> : <Shield />}
                    {person.kind === "dot"
                      ? "Protected designation"
                      : "Ultimate authority"}
                  </Badge>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </Panel>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold tracking-tight">
          {grouping === "department" ? "Departments" : "Reporting lines"}
        </h2>
        <Segmented
          label="Group colleagues by"
          value={grouping}
          onChange={setGrouping}
          options={[
            { value: "department", label: "Department" },
            { value: "manager", label: "Manager" },
          ]}
        />
      </div>
      <div className="columns-1 gap-4 md:columns-2 2xl:columns-3 4xl:columns-4">
        {grouping === "department"
          ? byDepartment.map((department) => {
              const members = groups.get(department.id) ?? [];
              const head = people.get(department.headId ?? "");
              const lead = head?.status === "archived" ? undefined : head;
              return (
                <Panel
                  key={department.id}
                  aria-label={department.name}
                  headingLevel="h3"
                  title={
                    <>
                      <DepartmentMark team={department} />
                      <Link
                        href={`/employees?department=${encodeURIComponent(department.id)}`}
                        className="inline-flex min-w-0 items-center rounded-sm wrap-anywhere hover:text-link hover:underline touch:min-h-11"
                      >
                        {department.name}
                      </Link>
                    </>
                  }
                  actions={
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {plural(members.length, "colleague")}
                    </span>
                  }
                  className="mb-4 break-inside-avoid"
                >
                  <div className="space-y-1 px-4 py-3 text-sm wrap-anywhere text-muted-foreground">
                    {department.description && <p>{department.description}</p>}
                    {lead && (
                      <p>
                        Led by{" "}
                        <Link
                          href={recordHref("person", lead.id)}
                          className="font-medium text-link hover:underline touch:inline-flex touch:min-h-11 touch:items-center"
                        >
                          {lead.name}
                        </Link>
                      </p>
                    )}
                  </div>
                  <Members people={members} teams={teams} />
                </Panel>
              );
            })
          : Array.from(groups, ([id, members]) => {
              const manager = people.get(id);
              return (
                <Panel
                  key={id}
                  headingLevel="h3"
                  aria-label={
                    manager
                      ? `Reports to ${manager.name}`
                      : "Manager unavailable"
                  }
                  title={
                    manager ? (
                      <Link
                        href={recordHref("person", manager.id)}
                        className="flex min-w-0 items-center gap-3 py-1 wrap-anywhere hover:text-link"
                      >
                        <TeamPortrait
                          employee={manager}
                          team={teams.get(manager.departmentId)}
                          className="size-12"
                        />
                        <span>
                          {manager.name}
                          <span className="block text-xs font-normal text-muted-foreground">
                            {manager.designation}
                          </span>
                        </span>
                      </Link>
                    ) : (
                      "Manager unavailable"
                    )
                  }
                  actions={
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {plural(members.length, "direct report")}
                    </span>
                  }
                  className="mb-4 break-inside-avoid"
                >
                  <Members people={members} teams={teams} showDepartment />
                </Panel>
              );
            })}
      </div>
    </>
  );
}

function Members({
  people,
  teams,
  showDepartment,
}: {
  people: Employee[];
  teams: Map<string, Department>;
  showDepartment?: boolean;
}) {
  if (!people.length) return null;
  return (
    <ul className="divide-y border-t">
      {people.map((person) => {
        const team = teams.get(person.departmentId);
        return (
          <li key={person.id}>
            <Link
              href={recordHref("person", person.id)}
              className="flex flex-wrap items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/60 focus-visible:-outline-offset-2"
            >
              <span className="flex min-w-0 flex-1 basis-40 items-center gap-3">
                <TeamPortrait
                  employee={person}
                  team={team}
                  className="size-11"
                />
                <span className="min-w-0 wrap-anywhere">
                  <span className="block font-medium">{person.name}</span>
                  <span className="block text-xs text-muted-foreground">
                    {person.designation}
                  </span>
                  {showDepartment && team && (
                    <span className="mt-1 block text-xs text-link">
                      {team.name}
                    </span>
                  )}
                </span>
              </span>
              <RecordStatus status={person.status} />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

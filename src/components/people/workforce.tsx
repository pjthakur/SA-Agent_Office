"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { MapPin, Plus, SearchX } from "lucide-react";
import type { Snapshot } from "@/lib/contracts";
import { cn } from "@/lib/cn";
import { recordHref } from "@/lib/workspace-search";
import { workerSeats, workerSeatSummary } from "@/lib/roster";
import { Button } from "@/components/ui/button";
import {
  CheckField,
  FilterSelect,
  SearchInput,
  focusField,
} from "../common/form";
import { EmptyState, PageHeader, ScrollRegion } from "../common/layout";
import { Segmented } from "../common/segmented";
import { RecordStatus } from "../common/status";
import {
  buildOfficeFloors,
  officeFloorHref,
  type OfficeFloor,
} from "../office/office-floors";
import { DepartmentMark, TeamPortrait } from "./department-identity";

export default function Workforce({
  data,
  onHire,
}: {
  data: Snapshot;
  onHire: () => void;
}) {
  const [query, setQuery] = useState("");
  const requested = useSearchParams().get("department") ?? "";
  const [archived, setArchived] = useState(false);
  const [view, setView] = useState<"portraits" | "list">("portraits");
  const portraits = view === "portraits";
  const { teams, floorByPerson } = useMemo(() => {
    const floors = buildOfficeFloors(data.employees, data.departments);
    const floorByPerson = new Map<string, OfficeFloor>();
    for (const floor of floors) {
      for (const person of floor.employees) floorByPerson.set(person.id, floor);
    }
    return {
      teams: new Map(data.departments.map((team) => [team.id, team])),
      floorByPerson,
    };
  }, [data.employees, data.departments]);
  const requestedTeam = teams.get(requested);
  const department = requestedTeam && !requestedTeam.archived ? requested : "";
  const search = query.trim().toLowerCase();
  const filtered = !!search || !!department;
  const list = data.employees.filter(
    (employee) =>
      employee.kind === "claude" &&
      (archived || employee.status !== "archived") &&
      (!department || employee.departmentId === department) &&
      (!search ||
        [
          employee.name,
          employee.designation,
          teams.get(employee.departmentId)?.name,
          ...employee.skills,
        ]
          .join(" ")
          .toLowerCase()
          .includes(search)),
  );
  function setDepartment(id: string) {
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("department", id);
    else url.searchParams.delete("department");
    if (url.href !== window.location.href)
      window.history.pushState(null, "", url);
  }
  function clearFilters() {
    setDepartment("");
    setQuery("");
    setArchived(false);
  }

  return (
    <>
      <PageHeader
        title="Workforce"
        description={`${workerSeatSummary(workerSeats(data.employees))}. The CEO and permanent COO Kuchu Puchu are counted separately.`}
      >
        <Button onClick={onHire}>
          <Plus /> Hire employees
        </Button>
      </PageHeader>
      <div className="mb-4 flex min-w-0 flex-wrap items-center gap-2">
        <SearchInput
          label="Search employees"
          placeholder="Search people, roles or skills"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <FilterSelect
          className="min-w-0 max-w-full max-sm:w-full max-sm:flex-none sm:max-w-64"
          label="Filter by department"
          value={department}
          onChange={(event) => setDepartment(event.target.value)}
        >
          <option value="">All departments</option>
          {data.departments
            .filter((item) => !item.archived)
            .map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
        </FilterSelect>
        <CheckField
          className="touch:min-h-11 items-center px-1"
          label="Show archived"
          checked={archived}
          onCheckedChange={(value) => setArchived(value === true)}
        />
        {filtered && (
          <Button
            variant="ghost"
            size="sm"
            onClick={(event) => {
              focusField(event.currentTarget);
              clearFilters();
            }}
          >
            Clear filters
          </Button>
        )}
      </div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2
          className="flex items-center gap-2 font-semibold tracking-tight"
          aria-live="polite"
        >
          {filtered ? "Matching employees" : "All employees"}
          <span className="text-sm font-normal text-muted-foreground tabular-nums">
            {list.length}
          </span>
        </h2>
        <Segmented
          label="Directory layout"
          value={view}
          onChange={setView}
          options={[
            { value: "portraits", label: "Portraits" },
            { value: "list", label: "List" },
          ]}
        />
      </div>
      {list.length ? (
        <ScrollRegion
          label="Employee directory"
          className="@container max-h-[78dvh] fit:max-h-[max(18rem,calc(100dvh-21rem))]"
        >
          <ul
            className={cn(
              portraits
                ? "grid grid-cols-[repeat(auto-fill,minmax(min(100%,18.5rem),1fr))] gap-3 4xl:grid-cols-5"
                : "divide-y overflow-hidden rounded-2xl border glass-panel shadow-panel",
            )}
          >
            {list.map((employee) => {
              const team = teams.get(employee.departmentId);
              const floor = floorByPerson.get(employee.id);
              const skills = employee.skills.join(", ");
              const match =
                search &&
                employee.skills.find((skill) =>
                  skill.toLowerCase().includes(search),
                );
              return (
                <li
                  key={employee.id}
                  data-slot="employee-row"
                  className={cn(
                    "relative isolate grid min-w-0 gap-3 px-4 transition-colors",
                    portraits
                      ? "grid-rows-[auto_1fr_auto] rounded-2xl border glass-panel pt-3 shadow-panel hover:border-input"
                      : "items-center py-2 hover:bg-muted/60 @min-[48rem]:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto]",
                  )}
                >
                  <Link
                    data-slot="person"
                    href={recordHref("person", employee.id)}
                    aria-label={employee.name}
                    className={cn(
                      "flex min-w-0 items-center gap-3 after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset",
                      portraits && "row-start-2 after:rounded-xl",
                    )}
                  >
                    <TeamPortrait
                      employee={employee}
                      team={team}
                      className={portraits ? "size-19" : "size-12"}
                    />
                    <span className="block min-w-0 wrap-anywhere">
                      <span
                        className={cn(
                          "block font-semibold tracking-tight",
                          portraits && "text-lg leading-6",
                        )}
                      >
                        {employee.name}
                      </span>
                      <small className="mt-0.5 block text-[0.8125rem] leading-5 text-muted-foreground">
                        {employee.designation}
                      </small>
                    </span>
                  </Link>
                  <div
                    className={cn(
                      "flex min-w-0 flex-wrap items-center justify-between gap-2",
                      portraits && "row-start-1",
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2 text-xs font-medium wrap-anywhere">
                      <DepartmentMark team={team} />
                      {team?.name ?? "Unassigned"}
                    </span>
                    <RecordStatus status={employee.status} />
                  </div>
                  <div
                    className={cn(
                      "min-w-0",
                      portraits ? "self-end" : "@min-[48rem]:w-56",
                    )}
                  >
                    <p
                      className="truncate text-xs text-muted-foreground"
                      title={skills}
                    >
                      {match ? (
                        <>
                          Matched skill{" "}
                          <strong className="font-medium text-link">
                            {match}
                          </strong>
                        </>
                      ) : (
                        skills || "No skills configured"
                      )}
                    </p>
                    <div
                      className={cn(
                        "flex min-h-9 flex-wrap items-center justify-between gap-2 text-xs",
                        portraits && "mt-3 min-h-11 border-t",
                      )}
                    >
                      <span className="text-muted-foreground tabular-nums">
                        Version {employee.version}
                      </span>
                      {floor && (
                        <Link
                          href={officeFloorHref(
                            "/office",
                            floor.id,
                            employee.id,
                          )}
                          aria-label={`Show ${employee.name} on floor ${floor.number}`}
                          title={floor.name}
                          className="relative z-10 inline-flex min-h-8 items-center gap-1 rounded-sm px-1 font-medium text-link hover:underline touch:min-h-11"
                        >
                          <MapPin aria-hidden="true" className="size-3.5" />
                          Floor {floor.number}
                        </Link>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </ScrollRegion>
      ) : (
        <EmptyState
          icon={SearchX}
          title="No matching colleagues"
          description="Try another search or add a new employee."
        />
      )}
      <p className="mt-3 text-xs text-muted-foreground">
        Configured competencies describe instructions. Practical expertise is
        demonstrated through completed assignments and reviews.
      </p>
    </>
  );
}

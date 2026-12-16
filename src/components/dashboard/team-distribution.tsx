"use client";

import { lazy, Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { Building2, UsersRound } from "lucide-react";
import type { Snapshot } from "@/lib/contracts";
import { cn } from "@/lib/cn";
import { Panel } from "../common/layout";
import { Segmented } from "../common/segmented";
import { officeFloorHref, type OfficeFloor } from "../office/office-floors";

// The legend and all navigation work even while Recharts is loading.
const DistributionRing = lazy(() => import("./distribution-ring"));

type Roster = Pick<Snapshot, "employees" | "departments">;
const chartColors = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-4)",
  "var(--chart-3)",
  "var(--chart-5)",
  "var(--input)",
  "var(--foreground)",
  "var(--muted-foreground)",
];

export function departmentCounts({ employees, departments }: Roster) {
  const counts = new Map<string, number>();
  for (const person of employees) {
    if (person.kind !== "claude" || person.status === "archived") continue;
    const id = person.departmentId;
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const teams = departments.flatMap(({ id, name, archived }) => {
    const count = counts.get(id);
    if (archived || !count) return [];
    counts.delete(id);
    return [
      {
        label: name,
        count,
        href: "/employees?department=" + encodeURIComponent(id),
      },
    ];
  });
  teams.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  const other = Array.from(counts.values()).reduce((sum, n) => sum + n, 0);
  if (other)
    teams.push({ label: "Unassigned", count: other, href: "/employees" });
  return teams;
}

export default function TeamDistribution({
  data,
  floors,
}: {
  data: Roster;
  floors: OfficeFloor[];
}) {
  const [view, setView] = useState<"teams" | "floors">("teams");
  const [highlight, setHighlight] = useState<string>();
  const groups = useMemo(() => {
    const rows =
      view === "teams"
        ? departmentCounts(data)
        : floors.map((floor) => ({
            label: floor.name,
            count: floor.employees.length,
            href: officeFloorHref("/office", floor.id),
          }));
    return rows.map((row, i) => ({
      ...row,
      fill: chartColors[i % chartColors.length],
    }));
  }, [data.employees, data.departments, floors, view]);
  const total = groups.reduce((n, group) => n + group.count, 0);
  const active = groups.find((group) => group.href === highlight);
  const label = view === "teams" ? "employees" : "desks";
  const Icon = view === "teams" ? UsersRound : Building2;
  return (
    <Panel
      title="Team distribution"
      actions={
        <Segmented
          label="Group team by"
          value={view}
          onChange={(next) => {
            setHighlight(undefined);
            setView(next);
          }}
          options={[
            { label: "Departments", value: "teams" },
            { label: "Floors", value: "floors" },
          ]}
        />
      }
      bodyClassName="@container"
    >
      <div className="grid items-center gap-3 px-4 py-4 @min-[22rem]:grid-cols-[9rem_minmax(0,1fr)] @min-[29rem]:gap-6">
        <div
          aria-hidden="true"
          className="relative grid size-36 place-items-center justify-self-center"
        >
          {total > 0 && (
            <Suspense
              fallback={
                <div className="absolute inset-1 rounded-full border-[16px] border-muted" />
              }
            >
              <DistributionRing
                groups={groups}
                activeHref={active?.href}
                onHighlight={setHighlight}
              />
            </Suspense>
          )}
          <div className="pointer-events-none absolute inset-6 flex flex-col items-center justify-center">
            <Icon className="size-4 text-muted-foreground" />
            <span className="text-3xl font-semibold tracking-tight tabular-nums">
              {active ? active.count : total}
            </span>
            <span className="text-xs text-muted-foreground">
              {active ? Math.round((active.count / total) * 100) + "%" : label}
            </span>
          </div>
        </div>
        <div
          className="max-h-56 overflow-y-auto"
          aria-label={
            view === "teams" ? "Employees by department" : "Desks by floor"
          }
          role="group"
        >
          {groups.map(({ href, fill, count, label }) => (
            <Link
              key={href}
              href={href}
              onMouseEnter={() => setHighlight(href)}
              onMouseLeave={() => setHighlight(undefined)}
              onFocus={() => setHighlight(href)}
              onBlur={() => setHighlight(undefined)}
              className={cn(
                "flex min-h-8 items-center gap-2 rounded-lg px-2 py-1 text-[0.8125rem] transition-colors focus-visible:-outline-offset-2 touch:min-h-11",
                active?.href === href && "bg-muted",
              )}
            >
              <svg
                className="size-2.5 shrink-0"
                aria-hidden="true"
                viewBox="0 0 10 10"
              >
                <rect width="10" height="10" rx="3" fill={fill} />
              </svg>
              <span className="min-w-0 flex-1 wrap-anywhere">{label}</span>
              <span className="font-semibold tabular-nums">{count}</span>
            </Link>
          ))}
          {!total && (
            <p className="text-sm text-muted-foreground">No {label} to show.</p>
          )}
        </div>
      </div>
      <p className="border-t px-4 py-2.5 text-xs text-muted-foreground">
        {view === "teams"
          ? "Select a department to see its employees."
          : "Desks include the founder and COO. Select a floor to open it."}
      </p>
    </Panel>
  );
}

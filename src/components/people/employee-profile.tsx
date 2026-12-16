"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Archive,
  ArchiveRestore,
  Check,
  Copy,
  ListChecks,
  MapPin,
  Pause,
  Play,
  Plus,
  Settings2,
} from "lucide-react";
import type { Employee, Snapshot } from "@/lib/contracts";
import { canAssignWork } from "@/lib/assignment-matching";
import { plural, when } from "@/lib/format";
import { recordHref } from "@/lib/workspace-search";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  buildOfficeFloors,
  findEmployeeFloor,
  officeFloorHref,
} from "../office/office-floors";
import { confirmAction } from "../common/confirm";
import {
  DocumentText,
  EmptyState,
  Facts,
  PageHeader,
  Panel,
} from "../common/layout";
import { Crumbs } from "../common/crumbs";
import { RecordStatus } from "../common/status";
import type { Perform } from "@/lib/client";
import EmployeeAdministration from "./employee-administration";
import EmployeeForm from "./employee-form";
import { DepartmentMark, TeamPortrait } from "./department-identity";

export default function EmployeeProfile({
  employee: e,
  data,
  perform,
  onTask,
}: {
  employee: Employee;
  data: Snapshot;
  perform: Perform;
  onTask: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const claude = e.kind === "claude";
  const team = data.departments.find((d) => d.id === e.departmentId);
  const manager = data.employees.find((person) => person.id === e.managerId);
  const floor = useMemo(
    () =>
      findEmployeeFloor(
        buildOfficeFloors(data.employees, data.departments),
        e.id,
      ),
    [data.employees, data.departments, e.id],
  );
  const update = (changes: object) =>
    void perform("employee.update", { id: e.id, ...changes }).catch(() => {});
  const activity = data.events
    .filter((event) => event.employeeId === e.id)
    .reverse();
  const [shown, setShown] = useState(40);
  return (
    <>
      <Crumbs
        items={[{ label: "Workforce", href: "/employees" }, { label: e.name }]}
      />
      <div className="mb-4 flex min-w-0 flex-wrap items-center gap-4 rounded-2xl border glass-panel p-4 shadow-panel sm:gap-5 sm:p-5">
        <TeamPortrait employee={e} team={team} className="size-20 sm:size-26" />
        <PageHeader
          className="mb-0 min-w-0 flex-1 basis-64 self-center"
          title={e.name}
          description={
            <span className="flex flex-wrap items-center gap-x-4 gap-y-1.5 wrap-anywhere">
              <span className="font-medium text-foreground">
                {e.designation}
              </span>
              {team && (
                <span className="flex min-w-0 items-center gap-2">
                  <DepartmentMark team={team} />
                  {team.name}
                </span>
              )}
            </span>
          }
          badges={
            <>
              <RecordStatus status={e.status} />
              <Badge variant="outline">
                {claude
                  ? "Claude employee"
                  : e.kind === "dot"
                    ? "Existing ChatGPT Dot"
                    : "Founder"}
              </Badge>
            </>
          }
        >
          {claude && (
            <>
              <Button variant="outline" onClick={() => setEditing(true)}>
                <Settings2 /> Edit configuration
              </Button>
              <Button
                onClick={onTask}
                disabled={!canAssignWork(e)}
                title={
                  canAssignWork(e)
                    ? undefined
                    : "Assignments require a ready employee with text output permission."
                }
              >
                <Plus /> Assign work
              </Button>
            </>
          )}
        </PageHeader>
      </div>
      <Tabs defaultValue="profile" className="gap-4">
        <TabsList>
          <TabsTrigger value="profile">Profile</TabsTrigger>
          <TabsTrigger value="instructions">Instructions</TabsTrigger>
          <TabsTrigger value="versions">Versions</TabsTrigger>
          <TabsTrigger value="activity">Activity</TabsTrigger>
        </TabsList>
        <TabsContent value="profile" className="space-y-4">
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(20rem,2fr)] lg:grid-rows-[auto_1fr_auto]">
            <Panel title="Role & responsibilities" bodyClassName="p-4">
              <p className="max-w-[75ch] text-muted-foreground">
                {e.personality}
              </p>
              <ul className="mt-3 max-w-[75ch] list-disc space-y-1.5 pl-5 marker:text-muted-foreground">
                {e.responsibilities.map((item) => (
                  <li key={item} className="wrap-anywhere marker:text-chart-2">
                    {item}
                  </li>
                ))}
              </ul>
              <h3 className="mt-5 mb-2 text-sm font-semibold">
                Configured skills
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {e.skills.map((skill) => (
                  <Badge
                    key={skill}
                    className="h-auto bg-selected px-2 py-1 whitespace-normal text-link wrap-anywhere"
                  >
                    {skill}
                  </Badge>
                ))}
              </div>
              <h3 className="mt-5 mb-2 text-sm font-semibold">Readiness</h3>
              <ul className="space-y-1.5">
                {e.readiness.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <Check
                      aria-hidden="true"
                      className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                    />
                    {item}
                  </li>
                ))}
              </ul>
            </Panel>
            <div className="space-y-4 lg:row-span-2">
              <Panel title="At a glance" bodyClassName="p-4">
                {(floor || claude) && (
                  <div className="mb-4 flex flex-wrap gap-2 border-b pb-4">
                    {floor && (
                      <Button asChild variant="outline">
                        <Link
                          href={officeFloorHref("/office", floor.id, e.id)}
                          aria-label={`Show ${e.name} on floor ${floor.number}, ${floor.name}`}
                        >
                          <MapPin /> Floor {floor.number}
                        </Link>
                      </Button>
                    )}
                    {claude && (
                      <Button asChild variant="outline">
                        <Link
                          href={`/tasks?assigneeId=${encodeURIComponent(e.id)}`}
                        >
                          <ListChecks /> View tasks
                        </Link>
                      </Button>
                    )}
                  </div>
                )}
                <Facts
                  items={[
                    {
                      label: "Office",
                      value: floor?.name ?? "No current desk",
                    },
                    {
                      label: "Reports to",
                      value: manager ? (
                        <Link
                          href={recordHref("person", manager.id)}
                          className="font-medium text-link hover:underline touch:inline-flex touch:min-h-11 touch:items-center"
                        >
                          {manager.name}
                        </Link>
                      ) : e.managerId ? (
                        "Manager unavailable"
                      ) : (
                        "No manager"
                      ),
                    },
                    { label: "Configuration", value: `Version ${e.version}` },
                    { label: "Model preference", value: e.model },
                    {
                      label: "Concurrency",
                      value: plural(e.maxConcurrent, "assignment"),
                    },
                    {
                      label: "Permissions",
                      value:
                        e.permissions
                          .map((item) => item.replaceAll("_", " "))
                          .join(", ") || "None",
                    },
                  ]}
                />
                {claude && (
                  <div className="mt-4 flex flex-wrap gap-2 border-t pt-4">
                    {e.status === "archived" ? (
                      <Button
                        variant="outline"
                        title="They return paused, so no work starts until you resume them."
                        onClick={() =>
                          update({
                            status: "paused",
                            activeTaskPolicy: "pause",
                          })
                        }
                      >
                        <ArchiveRestore /> Restore as paused
                      </Button>
                    ) : (
                      <>
                        <Button
                          variant="outline"
                          onClick={() =>
                            update({
                              status:
                                e.status === "paused" ? "ready" : "paused",
                              activeTaskPolicy: "pause",
                            })
                          }
                        >
                          {e.status === "paused" ? <Play /> : <Pause />}
                          {e.status === "paused" ? "Resume" : "Pause"}
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() => update({ action: "clone" })}
                        >
                          <Copy /> Duplicate
                        </Button>
                        <Button
                          variant="destructive"
                          onClick={async () => {
                            if (
                              await confirmAction({
                                title: `Archive ${e.name}?`,
                                description:
                                  "History and completed work will be preserved.",
                                action: "Archive employee",
                                destructive: true,
                              })
                            )
                              update({
                                status: "archived",
                                activeTaskPolicy: "pause",
                              });
                          }}
                        >
                          <Archive /> Archive
                        </Button>
                      </>
                    )}
                  </div>
                )}
              </Panel>
              <Panel title="Employee memory" bodyClassName="space-y-2 p-4">
                {e.memory.length ? (
                  e.memory.map((item, index) => <p key={index}>{item}</p>)
                ) : (
                  <p className="text-muted-foreground">
                    No memory has been recorded yet.
                  </p>
                )}
              </Panel>
            </div>
            <EmployeeAdministration
              employee={e}
              data={data}
              perform={perform}
            />
          </div>
        </TabsContent>
        <TabsContent value="instructions">
          <Panel
            title={`Execution instructions, version ${e.version}`}
            actions={<Badge>Approved role configuration</Badge>}
            bodyClassName="p-4"
          >
            <p className="mb-3 max-w-[75ch] text-muted-foreground">
              Task context adds company policies, relevant organizational
              records, temporary project roles and acceptance criteria. Running
              tasks retain their recorded version.
            </p>
            <DocumentText className="max-h-none">{e.instructions}</DocumentText>
          </Panel>
        </TabsContent>
        <TabsContent value="versions">
          <Panel title="Configuration history" count={e.history.length}>
            <ul className="divide-y">
              {e.history.map((version) => (
                <li
                  key={version.version}
                  className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3"
                >
                  <Badge variant="outline">Version {version.version}</Badge>
                  <div className="min-w-0 flex-1 basis-60">
                    <p className="font-medium">{version.config.designation}</p>
                    <p className="text-muted-foreground">{version.reason}</p>
                  </div>
                  <time className="text-xs text-muted-foreground">
                    {when(version.createdAt)}
                  </time>
                  {claude && version.version !== e.version && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        void perform("employee.restore", {
                          id: e.id,
                          version: version.version,
                        }).catch(() => {})
                      }
                    >
                      Restore
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </Panel>
        </TabsContent>
        <TabsContent value="activity">
          <Panel title="Activity" count={activity.length}>
            {activity.length ? (
              <ul className="divide-y">
                {activity.slice(0, shown).map((event) => (
                  <li
                    key={event.id}
                    className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-0.5 px-4 py-2.5"
                  >
                    <p className="min-w-0 wrap-anywhere">{event.message}</p>
                    <time className="text-xs text-muted-foreground">
                      {when(event.timestamp)}
                    </time>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                icon={Activity}
                title="No activity recorded yet"
                description="Configuration changes and runtime events appear here."
              />
            )}
            {activity.length > shown && (
              <div className="border-t p-3 text-center">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShown((count) => count + 40)}
                >
                  Show more
                </Button>
              </div>
            )}
          </Panel>
        </TabsContent>
      </Tabs>
      {claude && (
        <EmployeeForm
          employee={e}
          data={data}
          perform={perform}
          open={editing}
          onOpenChange={setEditing}
        />
      )}
    </>
  );
}

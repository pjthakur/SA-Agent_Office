"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  Building2,
  DraftingCompass,
  Landmark,
  List,
  Map,
  Microscope,
  SquareTerminal,
} from "lucide-react";
import type { Snapshot } from "@/lib/contracts";
import OfficeRoster from "./office-roster";
import { officeTaskSignals } from "./office-task-signals";
import OfficeRoomDirectory from "./office-room-directory";
import { officeRooms, officeDepth, positions } from "./office-rooms";
import OfficeMotionPreview from "./office-motion-preview";
import { useOfficeLeaseClock } from "./use-office-lease-clock";
import {
  buildOfficeFloors,
  findEmployeeFloor,
  officeFloorHref,
  resolveOfficeFloor,
} from "./office-floors";
import { OfficeLoading } from "./office-loading";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { SelectField } from "../common/form";
import { EmptyState, PageHeader } from "../common/layout";

export const OfficeCanvas = dynamic(() => import("./office-canvas"), {
  ssr: false,
  loading: OfficeLoading,
});

type OfficeWorkspaceProps = {
  data: Snapshot;
  editing: boolean;
  onOpenProfile: (id: string) => void;
  onMove: (id: string, x: number, y: number) => void;
};

const floorPreferenceKey = "sa-office-floor";
const floorIcons = {
  studio: DraftingCompass,
  engineering: SquareTerminal,
  lab: Microscope,
  executive: Landmark,
};

export default function OfficeWorkspace({
  data,
  editing,
  onOpenProfile,
  onMove,
}: OfficeWorkspaceProps) {
  const floorSelectId = useId();
  const [focusRequest, setFocusRequest] = useState<{
    id: string;
    sequence: number;
  } | null>(null);
  const [roomFocus, setRoomFocus] = useState<{
    floorId: string;
    roomId: string;
  } | null>(null);
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [graphicsUnavailable, setGraphicsUnavailable] = useState(false);
  const showDirectory = directoryOpen || graphicsUnavailable;
  const [requestedFloorId, setRequestedFloorId] = useState<string | null>(null);
  const [rememberedFloorId, setRememberedFloorId] = useState<string | null>(
    null,
  );
  const [locationPath, setLocationPath] = useState<string | null>(null);
  const activityNow = useOfficeLeaseClock(
    data.tasks,
    data.workerOnline === true,
  );
  const floor = useRef<HTMLElement>(null);
  const team = useRef<HTMLDivElement>(null);
  const inspectSelection = useRef(false);
  const employees = useMemo(
    () => data.employees.filter((employee) => employee.status !== "archived"),
    [data.employees],
  );
  const floors = useMemo(
    () => buildOfficeFloors(data.employees, data.departments),
    [data.employees, data.departments],
  );
  const deskSignals = useMemo(
    () => officeTaskSignals(data.tasks, data.approvals, data.artifacts),
    [data.tasks, data.approvals, data.artifacts],
  );
  const deskFloor = focusRequest && findEmployeeFloor(floors, focusRequest.id);
  const activeFloor =
    deskFloor ??
    resolveOfficeFloor(floors, requestedFloorId, rememberedFloorId);
  const roomId =
    roomFocus?.floorId === activeFloor?.id ? roomFocus?.roomId : undefined;
  const roomKind = activeFloor?.kind;
  const roomDepth =
    roomId && activeFloor ? officeDepth(positions(activeFloor.employees)) : 0;
  const selectedRoom = useMemo(
    () =>
      roomId && roomKind
        ? officeRooms(roomKind, roomDepth).find((room) => room.id === roomId)
        : undefined,
    [roomId, roomKind, roomDepth],
  );
  const floorTasks = useMemo(() => {
    const people = new Set(
      activeFloor?.employees.map((employee) => employee.id) || [],
    );
    return data.tasks.filter((task) => people.has(task.employeeId));
  }, [activeFloor, data.tasks]);
  const selectedId = deskFloor && focusRequest ? focusRequest.id : null;

  // Read only in the browser: no search-parameter hook or prerendering boundary.
  // Native history is supported by Next and gives floor changes Back/Forward.
  useEffect(() => {
    const readLocation = () => {
      const params = new URL(window.location.href).searchParams;
      const desk = params.get("desk");
      setRequestedFloorId(params.get("floor"));
      setLocationPath(window.location.pathname);
      inspectSelection.current = Boolean(desk);
      setFocusRequest((previous) =>
        desk ? { id: desk, sequence: (previous?.sequence ?? 0) + 1 } : null,
      );
      setRoomFocus(null);
    };
    try {
      setRememberedFloorId(localStorage.getItem(floorPreferenceKey));
    } catch {
      /* The current visit still supports floor navigation. */
    }
    readLocation();
    window.addEventListener("popstate", readLocation);
    return () => window.removeEventListener("popstate", readLocation);
  }, [editing]);

  useEffect(() => {
    if (
      !activeFloor ||
      locationPath !== (editing ? "/office/editor" : "/office")
    )
      return;
    const url = new URL(window.location.href);
    if (
      url.searchParams.get("floor") !== activeFloor.id ||
      (url.searchParams.has("desk") && !selectedId)
    ) {
      url.searchParams.set("floor", activeFloor.id);
      if (!selectedId) url.searchParams.delete("desk");
      window.history.replaceState(
        null,
        "",
        url.pathname + url.search + url.hash,
      );
      setRequestedFloorId(activeFloor.id);
    }
    setRememberedFloorId(activeFloor.id);
    try {
      localStorage.setItem(floorPreferenceKey, activeFloor.id);
    } catch {
      /* A URL still identifies the selected floor. */
    }
  }, [activeFloor?.id, selectedId, requestedFloorId, locationPath, editing]);

  function chooseFloor(id: string, deskId?: string) {
    if (!floors.some((record) => record.id === id)) return;
    setRequestedFloorId(id);
    setRememberedFloorId(id);
    if (!deskId) setFocusRequest(null);
    setRoomFocus(null);
    const url = new URL(window.location.href);
    if (
      url.searchParams.get("floor") !== id ||
      url.searchParams.get("desk") !== (deskId ?? null)
    ) {
      url.searchParams.set("floor", id);
      if (deskId) url.searchParams.set("desk", deskId);
      else url.searchParams.delete("desk");
      window.history.pushState(null, "", url.pathname + url.search + url.hash);
    }
    try {
      localStorage.setItem(floorPreferenceKey, id);
    } catch {
      /* Navigation remains available without saved preferences. */
    }
  }

  function focusDesk(id: string) {
    const target = findEmployeeFloor(floors, id);
    if (!target) return;
    chooseFloor(target.id, id);
    setDirectoryOpen(false);
    setFocusRequest((previous) => ({
      id,
      sequence: (previous?.sequence ?? 0) + 1,
    }));
  }

  function inspectDesk(id: string) {
    inspectSelection.current = true;
    focusDesk(id);
  }

  useEffect(() => {
    if (!focusRequest || !inspectSelection.current) return;
    inspectSelection.current = false;
    const details = team.current?.querySelector<HTMLElement>(
      "[data-selected-colleague]",
    );
    if (!details) return;
    if (
      details.getBoundingClientRect().top < 0 ||
      details.getBoundingClientRect().top > window.innerHeight - 120
    ) {
      reveal(details);
    } else {
      details.focus({ preventScroll: true });
    }
  }, [focusRequest]);

  function reveal(element: HTMLElement | null) {
    if (!element) return;
    element.focus({ preventScroll: true });
    element.scrollIntoView({ block: "start", behavior: "instant" });
  }

  return (
    <>
      <PageHeader
        title={editing ? "Arrange workstations" : "Virtual office"}
        description={
          editing
            ? "Drag a colleague to move their desk, or select them to set a precise position."
            : "Explore the building, find a colleague and see their current assignment."
        }
      >
        <Button
          variant="outline"
          className="lg:hidden"
          onClick={() => reveal(team.current)}
        >
          Team desk
        </Button>
        {activeFloor && (
          <Button
            variant="outline"
            aria-controls="office-floor-view"
            onClick={() => {
              setGraphicsUnavailable(false);
              setDirectoryOpen(!showDirectory);
              reveal(floor.current);
            }}
          >
            {showDirectory ? <Map /> : <List />}
            {graphicsUnavailable
              ? "Retry floor map"
              : directoryOpen
                ? "Floor map"
                : "Room directory"}
          </Button>
        )}
        <OfficeMotionPreview />
        <Button asChild variant="outline">
          <Link
            href={officeFloorHref(
              editing ? "/office" : "/office/editor",
              activeFloor?.id,
            )}
          >
            {editing ? "Finish arranging" : "Arrange desks"}
          </Link>
        </Button>
      </PageHeader>

      {floors.length > 0 && (
        <nav className="mb-4 min-w-0" aria-label="Office floors">
          <div className="grid min-w-0 gap-1.5 lg:hidden">
            <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
              <label
                htmlFor={floorSelectId}
                className="font-medium text-foreground"
              >
                Floor
              </label>
              {activeFloor && (
                <span id={`${floorSelectId}-count`}>
                  {activeFloor.employees.length}{" "}
                  {activeFloor.employees.length === 1 ? "person" : "people"}
                </span>
              )}
            </div>
            <SelectField
              id={floorSelectId}
              aria-label="Office floor"
              aria-controls="office-floor-view"
              aria-describedby={
                activeFloor ? `${floorSelectId}-count` : undefined
              }
              value={activeFloor?.id || ""}
              className="h-11 min-w-0 [&_select]:h-11 [&_select]:text-base"
              onChange={(event) => chooseFloor(event.target.value)}
              options={floors.map((record) => ({
                value: record.id,
                label: `Floor ${record.number}: ${record.name}`,
              }))}
            />
          </div>
          <div className="grid auto-cols-fr grid-flow-col gap-1.5 rounded-xl border bg-muted/70 p-1 max-lg:hidden">
            {floors.map((record) => {
              const departmentNames = record.departmentIds
                .map(
                  (id) =>
                    data.departments.find((department) => department.id === id)
                      ?.name || id,
                )
                .join(", ");
              const active = activeFloor?.id === record.id;
              const FloorIcon = floorIcons[record.kind];
              return (
                <Button
                  key={record.id}
                  variant="ghost"
                  className={cn(
                    "h-auto min-h-16 min-w-0 justify-start gap-2.5 rounded-lg px-2.5 py-2 text-left whitespace-normal text-muted-foreground hover:bg-card/70 hover:text-foreground xl:gap-3 xl:px-3.5",
                    active &&
                      "bg-card text-foreground shadow-panel ring-1 ring-link/30 hover:bg-card",
                  )}
                  data-floor-choice={record.id}
                  aria-controls="office-floor-view"
                  aria-describedby={`${floorSelectId}-${record.id}`}
                  onClick={() => chooseFloor(record.id)}
                  onKeyDown={(event) => {
                    if (
                      !["ArrowLeft", "ArrowRight", "Home", "End"].includes(
                        event.key,
                      )
                    )
                      return;
                    event.preventDefault();
                    const buttons = Array.from(
                      event.currentTarget.parentElement!.querySelectorAll(
                        "button",
                      ),
                    );
                    const step = event.key === "ArrowRight" ? 1 : -1;
                    const next =
                      event.key === "Home"
                        ? buttons[0]
                        : event.key === "End"
                          ? buttons[buttons.length - 1]
                          : buttons[
                              (buttons.indexOf(event.currentTarget) +
                                step +
                                buttons.length) %
                                buttons.length
                            ];
                    next.focus();
                    next.click();
                  }}
                  aria-label={
                    "Go to floor " + record.number + ": " + record.name
                  }
                  title={departmentNames}
                  aria-pressed={active}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "grid size-9 shrink-0 place-items-center rounded-lg border",
                      active
                        ? "border-link/15 bg-selected text-link"
                        : "bg-card/60 text-muted-foreground",
                    )}
                  >
                    <FloorIcon className="size-[1.125rem]" />
                  </span>
                  <span className="grid min-w-0 gap-0.5">
                    <span className="text-sm leading-5 font-semibold tracking-[-0.015em] wrap-anywhere">
                      {record.name}
                    </span>
                    <span
                      id={`${floorSelectId}-${record.id}`}
                      className="flex flex-wrap items-center gap-x-2 text-xs leading-4 font-normal text-muted-foreground tabular-nums"
                    >
                      <span
                        aria-hidden="true"
                        className={cn("font-medium", active && "text-link")}
                      >
                        Floor {String(record.number).padStart(2, "0")}
                      </span>
                      <span>
                        {record.employees.length}{" "}
                        {record.employees.length === 1 ? "person" : "people"}
                      </span>
                      {departmentNames && (
                        <span className="sr-only">, {departmentNames}</span>
                      )}
                    </span>
                  </span>
                </Button>
              );
            })}
          </div>
        </nav>
      )}

      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_21rem] xl:grid-cols-[minmax(0,1fr)_24rem] 3xl:grid-cols-[minmax(0,1fr)_28rem]">
        <section
          ref={floor}
          id="office-floor-view"
          className="relative h-[clamp(26rem,68dvh,46rem)] min-w-0 scroll-mt-18 overflow-hidden rounded-xl border bg-card shadow-panel focus:outline-none lg:h-[max(30rem,calc(100dvh-14.5rem))]"
          tabIndex={-1}
          aria-label={
            showDirectory ? "Office room directory" : "Interactive floor plan"
          }
          data-floor-id={activeFloor?.id}
        >
          {activeFloor && showDirectory ? (
            <OfficeRoomDirectory
              key={activeFloor.id}
              floors={floors}
              currentFloor={activeFloor}
              deskSignals={deskSignals}
              onLocate={
                graphicsUnavailable
                  ? undefined
                  : (target, room) => {
                      chooseFloor(target.id);
                      setRoomFocus({ floorId: target.id, roomId: room.id });
                      setDirectoryOpen(false);
                      reveal(floor.current);
                    }
              }
              onSelectPerson={inspectDesk}
            />
          ) : activeFloor ? (
            <OfficeCanvas
              employees={activeFloor.employees}
              tasks={floorTasks}
              deskSignals={deskSignals}
              editing={editing}
              onMove={onMove}
              onSelect={onOpenProfile}
              onFocus={editing ? focusDesk : inspectDesk}
              selectedId={selectedId}
              focusRequest={focusRequest}
              roomFocus={selectedRoom}
              onUnavailable={() => setGraphicsUnavailable(true)}
              floor={activeFloor}
              workerOnline={data.workerOnline}
              runtimeEnabled={data.settings.runtimeEnabled}
              billingConfirmed={data.settings.billingConfirmed}
              now={activityNow}
            />
          ) : (
            <div role="status">
              <EmptyState
                icon={Building2}
                title="No active office floors"
                description="Active company records will populate the building directory."
              />
            </div>
          )}
        </section>
        <div
          ref={team}
          className="min-w-0 scroll-mt-18 focus:outline-none lg:h-full"
          tabIndex={-1}
        >
          <OfficeRoster
            className="lg:max-h-[calc(100dvh-7rem)] lg:sticky lg:top-18"
            activity={data}
            deskSignals={deskSignals}
            employees={employees}
            tasks={data.tasks}
            departments={data.departments}
            selectedId={selectedId}
            onFocus={inspectDesk}
            floorEmployees={activeFloor?.employees}
            onClearSelection={() => activeFloor && chooseFloor(activeFloor.id)}
            onMove={editing ? onMove : undefined}
            onLocate={
              graphicsUnavailable
                ? undefined
                : (id) => {
                    focusDesk(id);
                    reveal(floor.current);
                  }
            }
            onOpenProfile={onOpenProfile}
            workerOnline={data.workerOnline}
            runtimeEnabled={data.settings.runtimeEnabled}
            billingConfirmed={data.settings.billingConfirmed}
            now={activityNow}
          />
        </div>
      </div>
    </>
  );
}

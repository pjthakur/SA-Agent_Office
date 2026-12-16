"use client";

import { useMemo, useState } from "react";
import { MapPin } from "lucide-react";
import type { OfficeFloor } from "./office-floors";
import type { OfficeTaskSignals } from "./office-task-signals";
import {
  deskRoomId,
  officeDepth,
  officeRooms,
  positions,
  type OfficeRoom,
} from "./office-rooms";
import { Button } from "@/components/ui/button";
import { plural } from "@/lib/format";
import { SearchInput } from "../common/form";
import { ScrollRegion } from "../common/layout";

interface Props {
  floors: OfficeFloor[];
  currentFloor: OfficeFloor;
  deskSignals?: ReadonlyMap<string, OfficeTaskSignals>;
  onLocate?: (floor: OfficeFloor, room: OfficeRoom) => void;
  onSelectPerson: (id: string) => void;
}

export default function OfficeRoomDirectory({
  floors,
  currentFloor,
  deskSignals,
  onLocate,
  onSelectPerson,
}: Props) {
  const [query, setQuery] = useState("");
  const search = query.trim().toLocaleLowerCase();
  const groups = useMemo(
    () =>
      floors.map((floor) => {
        const desks = positions(floor.employees);
        const rooms = officeRooms(floor.kind, officeDepth(desks));
        return {
          floor,
          rooms: rooms.map((room) => ({
            room,
            desks: desks.filter(
              (point) => deskRoomId(rooms, point) === room.id,
            ),
          })),
        };
      }),
    [floors],
  );
  const matches = groups
    .map(({ floor, rooms }) => {
      if (!search)
        return { floor, rooms: floor.id === currentFloor.id ? rooms : [] };
      const direct = rooms.filter(
        ({ room, desks }) =>
          room.name.toLocaleLowerCase().includes(search) ||
          desks.some(({ employee }) =>
            employee.name.toLocaleLowerCase().includes(search),
          ),
      );
      return {
        floor,
        rooms:
          direct.length || !floor.name.toLocaleLowerCase().includes(search)
            ? direct
            : rooms,
      };
    })
    .filter(({ rooms }) => rooms.length > 0);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="shrink-0 space-y-2 border-b px-4 py-3">
        <h2 className="text-sm font-semibold">Room directory</h2>
        {!onLocate && (
          <p role="status" className="text-muted-foreground">
            The floor map is unavailable. Browse rooms and assigned desks here.
          </p>
        )}
        <SearchInput
          type="search"
          label="Search rooms across all floors"
          placeholder="Find a room, floor or colleague"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </header>
      <ScrollRegion label="Room search results" className="flex-1">
        {matches.map(({ floor, rooms }) => (
          <section key={floor.id}>
            <h3 className="sticky top-0 z-1 border-b bg-muted px-4 py-1.5 text-xs font-medium text-muted-foreground">
              Floor {floor.number}, {floor.name}
            </h3>
            {rooms.map(({ room, desks }) => (
              <details key={room.id} className="border-b">
                <summary className="px-4 py-2.5 hover:bg-muted/60">
                  <strong className="font-medium">{room.name}</strong>{" "}
                  <span className="text-muted-foreground">
                    {plural(desks.length, "desk")}
                  </span>
                </summary>
                <div className="space-y-2 px-4 pb-3 pl-8">
                  {desks.length ? (
                    <ul aria-label="Assigned desks">
                      {desks.map(({ employee }) => {
                        const signals = deskSignals?.get(employee.id);
                        const detailId = `room-desk-${employee.id}`;
                        return (
                          <li
                            key={employee.id}
                            className="flex flex-wrap items-center gap-x-3"
                          >
                            <button
                              type="button"
                              className="py-1 text-left text-link hover:underline touch:min-h-11"
                              aria-describedby={signals ? detailId : undefined}
                              onClick={() => onSelectPerson(employee.id)}
                            >
                              {employee.name}
                            </button>
                            {signals && (
                              <span
                                id={detailId}
                                className="text-xs text-warning"
                              >
                                {[
                                  signals.waiting.length > 0 &&
                                    "Waiting on tasks",
                                  signals.approvals.length > 0 &&
                                    "Needs your approval",
                                ]
                                  .filter(Boolean)
                                  .join(", ")}
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="text-muted-foreground">No assigned desks.</p>
                  )}
                  {onLocate && (
                    <Button
                      variant="outline"
                      size="sm"
                      aria-label={`Show ${room.name} on the map`}
                      onClick={() => onLocate(floor, room)}
                    >
                      <MapPin /> Show on map
                    </Button>
                  )}
                </div>
              </details>
            ))}
          </section>
        ))}
        {!matches.length && (
          <p
            className="px-4 py-8 text-center text-muted-foreground"
            role="status"
          >
            No matching rooms or assigned desks.
          </p>
        )}
      </ScrollRegion>
    </div>
  );
}

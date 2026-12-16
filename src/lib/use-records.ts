"use client";
import { useMemo } from "react";
import { useOfficeLeaseClock } from "@/components/office/use-office-lease-clock";
import type { Snapshot } from "./contracts";
import { indexRecords, type RecordIndex } from "./run-archive";

/** Index the shared snapshot once per update. No request, no polling. */
export function useRecords(data: Snapshot): RecordIndex {
  const now = useOfficeLeaseClock(data.tasks, data.workerOnline === true);
  return useMemo(() => indexRecords(data, now), [data, now]);
}

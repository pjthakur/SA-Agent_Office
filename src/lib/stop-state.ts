import type { Snapshot } from "./contracts";

export interface StopState {
  phase: "clear" | "waiting" | "received" | "unconfirmed";
  label: string;
  detail: string;
  requestedAt?: string;
}

type StopRecords = Pick<
  Snapshot,
  "settings" | "workerOnline" | "events" | "tasks"
>;

/**
 * Describe what the record proves about an emergency stop. The stop itself is
 * one setting. The worker checks that setting before every heartbeat it writes,
 * so only a later heartbeat shows it has received the stop.
 */
export function stopState(data: StopRecords): StopState {
  const { settings, workerOnline, events, tasks } = data;
  if (!settings.emergencyStop)
    return { phase: "clear", label: "Emergency stop is off", detail: "" };
  const requestedAt = events.findLast(
    (event) =>
      event.type === "settings.updated" &&
      event.message.includes("emergencyStop"),
  )?.timestamp;
  const cancelled = requestedAt
    ? events.filter(
        (event) =>
          event.type === "task.cancelled" &&
          event.message.startsWith("Emergency stop") &&
          Math.abs(Date.parse(event.timestamp) - Date.parse(requestedAt)) <
            1000,
      ).length
    : 0;
  const working = tasks.filter((task) => task.status === "working").length;
  const work = !requestedAt
    ? "The record no longer says when it was pressed."
    : cancelled === 0
      ? "No assignment was running."
      : `${cancelled} running ${cancelled === 1 ? "assignment was" : "assignments were"} cancelled.`;
  const heartbeat = Date.parse(settings.workerHeartbeat ?? "");
  const received =
    !!requestedAt && heartbeat > Date.parse(requestedAt) + 1000 && !working;
  if (received)
    return {
      phase: "received",
      label: "Stopped, worker confirmed",
      detail: `New work is blocked. ${work} The worker received the stop${cancelled ? " and was told to end those processes" : ""}.`,
      requestedAt,
    };
  if (workerOnline === true)
    return {
      phase: "waiting",
      label: "Stop recorded, waiting for the worker",
      detail: `New work is blocked. ${work} The worker has not confirmed the stop yet.`,
      requestedAt,
    };
  return {
    phase: "unconfirmed",
    label: "Stop recorded, worker not responding",
    detail: `New work is blocked. ${work} The worker is offline, so this app cannot confirm that every process ended. Check the terminal that runs GPT HQ.`,
    requestedAt,
  };
}

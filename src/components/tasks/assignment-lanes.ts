import type { TaskStatus } from "@/lib/contracts";
import {
  CircleCheckBig,
  CircleDashed,
  CirclePause,
  Layers3,
  type LucideIcon,
} from "lucide-react";

/** Shared by the board and project links so their attention counts agree. */
export const attentionStatuses: readonly TaskStatus[] = [
  "blocked",
  "failed",
  "quota_limited",
  "awaiting_approval",
];

export interface AssignmentLane {
  id: string;
  label: string;
  statuses: readonly TaskStatus[];
  icon: LucideIcon;
  tint: string;
  empty: string;
}

export const assignmentLanes: readonly AssignmentLane[] = [
  {
    id: "queue",
    label: "Queue",
    statuses: ["queued", "held", "paused"],
    icon: Layers3,
    tint: "bg-chart-1/15 text-chart-1",
    empty: "New, held and paused assignments appear here.",
  },
  {
    id: "progress",
    label: "In progress",
    statuses: ["working"],
    icon: CircleDashed,
    tint: "bg-chart-3/15 text-chart-3",
    empty: "Assignments move here when the worker starts them.",
  },
  {
    id: "attention",
    label: "Needs attention",
    statuses: attentionStatuses,
    icon: CirclePause,
    tint: "bg-chart-4/15 text-chart-4",
    empty: "Blocked work, errors and approval requests appear here.",
  },
  {
    id: "closed",
    label: "Closed",
    statuses: ["completed", "cancelled"],
    icon: CircleCheckBig,
    tint: "bg-chart-2/15 text-chart-2",
    empty: "The most recent completions and cancellations appear here.",
  },
];

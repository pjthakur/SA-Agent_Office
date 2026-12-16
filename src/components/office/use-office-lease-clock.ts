"use client";

import { useEffect, useMemo, useState } from "react";
import type { Task } from "@/lib/contracts";

type Visibility = Pick<
  Document,
  "hidden" | "addEventListener" | "removeEventListener"
>;

export function nearestWorkingLease(
  tasks: readonly Task[],
  now: number,
): number | undefined {
  let nearest: number | undefined;
  for (const task of tasks) {
    if (task.status !== "working" || !task.leaseOwner || !task.leaseExpiresAt)
      continue;
    const expires = Date.parse(task.leaseExpiresAt);
    if (
      Number.isFinite(expires) &&
      expires > now &&
      (nearest === undefined || expires < nearest)
    )
      nearest = expires;
  }
  return nearest;
}

/** One finite timeout at the nearest observed lease boundary, never a polling loop. */
export function watchOfficeLeases(
  tasks: readonly Task[],
  refresh: () => void,
  visibility: Visibility,
  now: () => number = Date.now,
): () => void {
  if (nearestWorkingLease(tasks, now()) === undefined) return () => {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  let active = true;
  const clear = () => {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
  };
  const arm = () => {
    clear();
    if (!active || visibility.hidden) return;
    const current = now(),
      nearest = nearestWorkingLease(tasks, current);
    if (nearest === undefined) {
      visibility.removeEventListener("visibilitychange", restore);
      return;
    }
    timer = setTimeout(
      () => {
        timer = undefined;
        if (!active || visibility.hidden) return;
        refresh();
        arm();
      },
      Math.min(2_147_483_647, Math.max(1, nearest - current)),
    );
  };
  const restore = () => {
    clear();
    if (!active || visibility.hidden) return;
    refresh();
    arm();
  };
  visibility.addEventListener("visibilitychange", restore);
  arm();
  return () => {
    active = false;
    clear();
    visibility.removeEventListener("visibilitychange", restore);
  };
}

/** A full office/overview owns the clock; descendants accept inheritedNow without new timers. */
export function useOfficeLeaseClock(
  tasks: readonly Task[],
  enabled = true,
  inheritedNow?: number,
): number {
  const [updatedAt, setUpdatedAt] = useState(Date.now);
  const current = useMemo(
    () => Math.max(updatedAt, Date.now()),
    [tasks, updatedAt, enabled],
  );
  useEffect(() => {
    if (!enabled || inheritedNow !== undefined) return;
    return watchOfficeLeases(tasks, () => setUpdatedAt(Date.now()), document);
  }, [tasks, enabled, inheritedNow]);
  return inheritedNow ?? current;
}

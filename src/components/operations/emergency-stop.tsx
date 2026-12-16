"use client";
import { useState } from "react";
import { OctagonX, RotateCcw } from "lucide-react";
import type { Perform } from "@/lib/client";
import type { Snapshot } from "@/lib/contracts";
import { stopState, type StopState } from "@/lib/stop-state";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { confirmAction } from "../common/confirm";

const tones: Record<StopState["phase"], string> = {
  clear: "",
  received: "bg-muted",
  waiting: "bg-warning-muted text-warning",
  unconfirmed: "bg-destructive-muted text-destructive",
};

/** The one stop control. The button asks; the record says what happened. */
export function EmergencyStopButton({
  data,
  perform,
  className,
}: {
  data: Snapshot;
  perform: Perform;
  className?: string;
}) {
  const [request, setRequest] = useState<"idle" | "sending" | "failed">("idle");
  const active = data.settings.emergencyStop;
  async function stop() {
    const confirmed = await confirmAction({
      title: "Stop all active processes and block new executions?",
      description:
        "Running assignments are cancelled, the queue is paused and Claude execution is disabled. Saved work is kept.",
      action: "Stop everything",
      destructive: true,
    });
    if (!confirmed) return;
    setRequest("sending");
    try {
      await perform("settings.update", {
        emergencyStop: true,
        paused: true,
        runtimeEnabled: false,
      });
      setRequest("idle");
    } catch {
      setRequest("failed");
    }
  }
  return (
    <div className={cn("flex items-center gap-2", className)}>
      {request === "failed" && !active && (
        <span role="alert" className="text-xs font-medium text-destructive">
          The stop was not recorded. Try again.
        </span>
      )}
      <Button
        variant="destructive"
        className="border-destructive/50 font-semibold max-lg:min-h-11"
        disabled={active || request === "sending"}
        onClick={() => void stop()}
      >
        <OctagonX aria-hidden="true" />
        {active
          ? "Stop is active"
          : request === "sending"
            ? "Requesting stop"
            : "Emergency stop"}
      </Button>
    </div>
  );
}

/** What the record proves after a stop, shown on every page until cleared. */
export function StopNotice({
  data,
  perform,
}: {
  data: Snapshot;
  perform: Perform;
}) {
  const state = stopState(data);
  return (
    <div role="status" data-stop-phase={state.phase} className="shrink-0">
      {state.phase !== "clear" && (
        <div
          className={cn(
            "flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-gutter py-2 text-sm",
            tones[state.phase],
          )}
        >
          <OctagonX className="size-4 shrink-0" aria-hidden="true" />
          <p className="min-w-0 flex-1 basis-60">
            <strong className="font-semibold">{state.label}.</strong>{" "}
            {state.detail}
          </p>
          <Button
            size="sm"
            variant="outline"
            className="text-foreground max-lg:min-h-11"
            onClick={() =>
              void perform("settings.update", {
                emergencyStop: false,
                paused: true,
              }).catch(() => {})
            }
          >
            <RotateCcw aria-hidden="true" />
            Clear stop
          </Button>
        </div>
      )}
    </div>
  );
}

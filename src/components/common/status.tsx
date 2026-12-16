import type { Tone } from "@/lib/run-archive";
import { Badge } from "@/components/ui/badge";

const variants = {
  neutral: "secondary",
  info: "info",
  good: "success",
  warn: "warning",
  bad: "destructive",
} as const;

/** A tinted label. The words carry the meaning; colour only supports them. */
export function StatusBadge({
  tone = "neutral",
  ...props
}: Omit<React.ComponentProps<typeof Badge>, "variant"> & { tone?: Tone }) {
  return <Badge variant={variants[tone]} {...props} />;
}

const statusTones: Record<string, Tone> = {
  approved: "good",
  ready: "good",
  working: "info",
  active: "info",
  in_progress: "info",
  in_review: "info",
  awaiting_approval: "warn",
  pending: "warn",
  blocked: "bad",
  failed: "bad",
  quota_limited: "bad",
  rejected: "bad",
};

/** The stored status of a record, spelled out. */
export function RecordStatus({ status }: { status: string }) {
  return (
    <StatusBadge tone={statusTones[status]}>
      <span className="inline-block truncate first-letter:uppercase">
        {status.replaceAll("_", " ")}
      </span>
    </StatusBadge>
  );
}

const stageStatuses: Record<string, { label: string; tone: Tone }> = {
  pending: { label: "Not reached", tone: "neutral" },
  running: { label: "Running", tone: "info" },
  not_running: { label: "Not running", tone: "warn" },
};

/** A workflow stage. "Pending" reads as waiting on you, so it is spelled out. */
export function StageStatus({ status }: { status: string }) {
  const known = stageStatuses[status];
  return known ? (
    <StatusBadge tone={known.tone}>{known.label}</StatusBadge>
  ) : (
    <RecordStatus status={status} />
  );
}

export function SimulatedBadge({
  children = "Simulation",
  className,
}: {
  children?: string;
  className?: string;
}) {
  return (
    <Badge variant="outline" className={className}>
      {children}
    </Badge>
  );
}

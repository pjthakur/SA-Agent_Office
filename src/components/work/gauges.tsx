import { cn } from "@/lib/cn";

/** Stage states share these fills in the ring, the bar and the pipeline. */
export const stageFills: Record<string, string> = {
  completed: "bg-success stroke-success",
  running: "bg-info stroke-info",
  not_running: "bg-warning stroke-warning",
  awaiting_approval: "bg-warning stroke-warning",
  failed: "bg-destructive stroke-destructive",
  blocked: "bg-destructive stroke-destructive",
};
const idle = "bg-input/45 stroke-input/45";

/** One segment per stage, in order. The text beside it carries the count. */
export function StageBar({
  statuses,
  className,
}: {
  statuses: string[];
  className?: string;
}) {
  return (
    <span aria-hidden="true" className={cn("flex h-1.5 gap-0.5", className)}>
      {statuses.map((status, position) => (
        <span
          key={position}
          className={cn(
            "min-w-0.5 flex-1 rounded-[2px]",
            stageFills[status] ?? idle,
          )}
        />
      ))}
    </span>
  );
}

const point = (degrees: number, radius: number) => {
  const angle = ((degrees - 90) * Math.PI) / 180;
  return `${(24 + radius * Math.cos(angle)).toFixed(2)} ${(24 + radius * Math.sin(angle)).toFixed(2)}`;
};
const arc = (from: number, to: number, radius = 20) =>
  `M${point(from, radius)}A${radius} ${radius} 0 ${to - from > 180 ? 1 : 0} 1 ${point(to, radius)}`;

/** The same stages as a ring, with the finished count in the middle. */
export function StageRing({
  statuses,
  className,
}: {
  statuses: string[];
  className?: string;
}) {
  const slice = 360 / statuses.length;
  const gap = statuses.length > 1 ? 9 : 0.01;
  return (
    <svg
      viewBox="0 0 48 48"
      aria-hidden="true"
      className={cn("size-12 shrink-0", className)}
    >
      {statuses.map((status, position) => (
        <path
          key={position}
          d={arc(position * slice + gap / 2, (position + 1) * slice - gap / 2)}
          fill="none"
          strokeWidth="5"
          className={cn("bg-transparent!", stageFills[status] ?? idle)}
        />
      ))}
      <text
        x="24"
        y="24"
        textAnchor="middle"
        dominantBaseline="central"
        className="fill-foreground text-[15px] font-semibold"
      >
        {statuses.filter((status) => status === "completed").length}
      </text>
    </svg>
  );
}

/** How full something is, against a limit that is known. */
export function DialGauge({
  share,
  className,
}: {
  /** Leave out when nothing was measured. The dial then stays dashed. */
  share?: number;
  className?: string;
}) {
  const track = arc(-120, 120, 19);
  const full = Math.min(1, share ?? 0);
  return (
    <svg
      viewBox="0 0 48 42"
      aria-hidden="true"
      className={cn("h-12 w-auto shrink-0", className)}
    >
      <path
        d={track}
        fill="none"
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray={share === undefined ? "0.5 7" : undefined}
        className={share === undefined ? "stroke-input/70" : "stroke-input/35"}
      />
      {share !== undefined && full > 0 && (
        <path
          d={arc(-120, -120 + Math.max(3, full * 240), 19)}
          fill="none"
          strokeWidth="5"
          strokeLinecap="round"
          className={
            full >= 0.9
              ? "stroke-destructive"
              : full >= 0.75
                ? "stroke-warning"
                : "stroke-chart-1"
          }
        />
      )}
      <text
        x="24"
        y="25"
        textAnchor="middle"
        dominantBaseline="central"
        className="fill-foreground text-[12px] font-semibold"
      >
        {share === undefined
          ? "–"
          : full > 0 && full < 0.01
            ? "<1%"
            : `${Math.round(full * 100)}%`}
      </text>
    </svg>
  );
}

export interface Part {
  label: string;
  value: number;
  className: string;
}

/** One total split into parts. The list beside it names them with numbers. */
export function SplitBar({
  parts,
  className,
}: {
  parts: Part[];
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn("flex h-2 gap-0.5 overflow-hidden rounded-full", className)}
    >
      {parts
        .filter((part) => part.value > 0)
        .map((part) => (
          <span
            key={part.label}
            title={part.label}
            className={cn("min-w-1", part.className)}
            style={{ flexGrow: part.value, flexBasis: 0 }}
          />
        ))}
    </span>
  );
}

/** Estimates and empty readings are hatched, so they never pass for measured. */
export const hatched =
  "bg-[repeating-linear-gradient(135deg,var(--input)_0_2px,transparent_2px_6px)]";

import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { plural } from "@/lib/format";
import { tokens, type UsageSummary } from "@/lib/usage";
import { DialGauge, hatched, SplitBar, type Part } from "./gauges";

export const usageParts = (usage: UsageSummary): Part[] => [
  { label: "Sent new", value: usage.input, className: "bg-chart-1" },
  { label: "Saved to cache", value: usage.cacheWrite, className: "bg-chart-4" },
  { label: "Read from cache", value: usage.cacheRead, className: "bg-chart-3" },
  { label: "Written back", value: usage.output, className: "bg-chart-5" },
];

/** What the numbers do and do not cover, in one place. */
export function usageNote(usage: UsageSummary): string | undefined {
  if (usage.measured && usage.unmeasured)
    return `${plural(usage.unmeasured, "assignment")} ran before recording began, so ${usage.unmeasured === 1 ? "it is" : "they are"} not counted.`;
  if (usage.unmeasured)
    return "This work ran before recording began. The estimate covers the instructions that were sent, not the answers.";
  if (!usage.measured && usage.simulated)
    return "Simulations never contact Claude, so they use no tokens.";
}

/** Tokens, context and who used them. Numbers come from Claude's own results. */
export function UsageView({
  usage,
  person,
  className,
}: {
  usage: UsageSummary;
  person: (employeeId: string) => { name: string; avatar: ReactNode };
  className?: string;
}) {
  const parts = usageParts(usage);
  const note = usageNote(usage);
  const most = usage.people[0]?.total ?? 1;
  return (
    <div
      data-slot="usage"
      className={cn("@container/usage space-y-5 text-sm", className)}
    >
      <div className="grid gap-5 @min-[30rem]/usage:grid-cols-[minmax(0,1fr)_auto] @min-[30rem]/usage:gap-8">
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">
            {usage.measured
              ? "Tokens used"
              : usage.estimate
                ? "Instructions sent, estimated"
                : "Tokens used"}
          </p>
          <p className="mt-0.5 text-3xl leading-tight font-semibold tracking-[-0.03em]">
            {usage.measured
              ? tokens(usage.total)
              : usage.estimate
                ? `About ${tokens(usage.estimate)}`
                : "None yet"}
          </p>
          {usage.measured ? (
            <>
              <SplitBar parts={parts} className="mt-3 h-2.5" />
              <dl className="mt-3 grid gap-x-6 gap-y-1.5 @min-[27rem]/usage:grid-cols-2">
                {parts.map((part) => (
                  <div key={part.label} className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className={cn("size-2.5 rounded-[3px]", part.className)}
                    />
                    <dt className="text-muted-foreground">{part.label}</dt>
                    <dd className="ml-auto font-medium tabular-nums">
                      {tokens(part.value)}
                    </dd>
                  </div>
                ))}
              </dl>
            </>
          ) : (
            <span
              aria-hidden="true"
              className={cn("mt-3 block h-2.5 rounded-full", hatched)}
            />
          )}
        </div>
        <div className="flex items-center gap-4 @min-[30rem]/usage:w-44 @min-[30rem]/usage:flex-col @min-[30rem]/usage:items-start @min-[30rem]/usage:gap-2">
          <DialGauge share={usage.peak?.share} className="h-16" />
          <div className="min-w-0">
            <p className="font-medium">
              {usage.peak ? "Fullest context" : "Context not recorded"}
            </p>
            <p className="text-xs leading-5 text-muted-foreground">
              {usage.peak
                ? `${tokens(usage.peak.tokens)} of ${tokens(usage.peak.window)} tokens, ${person(usage.peak.task.employeeId).name}`
                : "Shown once Claude reports how much it can hold."}
            </p>
          </div>
        </div>
      </div>
      {note && (
        <p className="text-xs leading-5 text-muted-foreground">{note}</p>
      )}
      {usage.people.length > 0 && (
        <section>
          <h3 className="text-xs font-medium text-muted-foreground">
            {usage.people[0].estimated
              ? "Estimated instructions by person"
              : "Tokens by person"}
          </h3>
          <ul className="mt-2 space-y-2">
            {usage.people.map(({ employeeId, total, estimated }) => {
              const { name, avatar } = person(employeeId);
              return (
                <li
                  key={employeeId}
                  className="grid grid-cols-[1.5rem_minmax(0,7rem)_minmax(0,1fr)_3.5rem] items-center gap-2.5"
                >
                  <span aria-hidden="true">{avatar}</span>
                  <span className="truncate" title={name}>
                    {name}
                  </span>
                  <span
                    aria-hidden="true"
                    className={cn(
                      "block h-2 min-w-1 rounded-r-[4px]",
                      estimated ? hatched : "bg-chart-1",
                    )}
                    style={{ width: `${(total / most) * 100}%` }}
                  />
                  <span className="text-right text-xs font-medium tabular-nums">
                    {tokens(total)}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Figures read from the records, set as one line rather than a row of cards. */
export function StatStrip({
  items,
  className,
}: {
  items: { label: string; value: ReactNode }[];
  className?: string;
}) {
  return (
    <dl className={cn("flex flex-wrap gap-x-6 gap-y-2", className)}>
      {items.map((item) => (
        <div key={item.label} className="flex items-baseline gap-1.5">
          <dt className="order-2 text-sm text-muted-foreground">
            {item.label}
          </dt>
          <dd
            data-slot="metric-value"
            className="text-base font-semibold tabular-nums"
          >
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

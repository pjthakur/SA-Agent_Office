"use client";
import { useMemo } from "react";
import Link from "next/link";
import { employeeName } from "@/lib/run-archive";
import { summarizeUsage } from "@/lib/usage";
import Avatar from "../avatar";
import { UsageView } from "../work/usage-view";
import type { RunPanelProps } from "./console-panels";

export function UsagePanel({ index, run }: RunPanelProps) {
  const usage = useMemo(
    () => summarizeUsage(index.tasksByRun.get(run.id) ?? []),
    [index, run.id],
  );
  return (
    <div className="p-4">
      <UsageView
        usage={usage}
        person={(id) => ({
          name: employeeName(index, id),
          avatar: <Avatar employee={index.employees.get(id)} size={24} />,
        })}
      />
      <p className="mt-4 border-t pt-3 text-xs leading-5 text-muted-foreground">
        Counts come from Claude&rsquo;s own results. Only Claude can show what
        is left of your plan.{" "}
        <Link
          href="/intelligence"
          className="text-link underline-offset-4 hover:underline"
        >
          All usage
        </Link>
      </p>
    </div>
  );
}

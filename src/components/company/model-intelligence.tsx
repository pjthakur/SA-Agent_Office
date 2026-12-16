"use client";
import { useMemo } from "react";
import { plainTitle } from "@/lib/run-archive";
import { summarizeUsage } from "@/lib/usage";
import Link from "next/link";
import { Route } from "lucide-react";
import type { Perform } from "@/lib/client";
import type { Snapshot } from "@/lib/contracts";
import { plural } from "@/lib/format";
import { recordHref } from "@/lib/workspace-search";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import Avatar from "../avatar";
import { UsageView } from "../work/usage-view";
import { FormField, SelectField } from "../common/form";
import { EmptyState, Facts, PageHeader, Panel } from "../common/layout";

const policies = [
  { value: "balanced", label: "Balanced" },
  { value: "quality", label: "Maximum quality" },
  { value: "efficiency", label: "Maximum efficiency" },
  { value: "preservation", label: "Subscription preservation" },
  { value: "claude_only", label: "Claude only" },
  { value: "manual", label: "Manual model selection" },
];

const tiers = [
  { name: "Haiku", use: "Routine extraction and low-risk formatting" },
  { name: "Sonnet", use: "Research, production and standard analysis" },
  { name: "Opus", use: "Complex reasoning and final audits" },
];

export default function ModelIntelligence({
  data,
  perform,
}: {
  data: Snapshot;
  perform: Perform;
}) {
  const completed = data.tasks.filter(
    (task) => task.status === "completed" && !task.simulated,
  );
  const usage = useMemo(() => summarizeUsage(data.tasks), [data.tasks]);
  const routed = data.tasks
    .filter((task) => task.routingReason)
    .slice(-12)
    .reverse();
  return (
    <>
      <PageHeader
        title="Model intelligence"
        description="How a Claude model is chosen for each assignment. Work runs on the existing subscription only, with no API keys and no paid fallback."
      />
      <div className="grid items-start gap-4 4xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)_minmax(0,2fr)]">
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(20rem,2fr)]">
          <Panel title="Model selection policy">
            <div className="space-y-4 p-4">
              <p className="max-w-[75ch] text-muted-foreground">
                A local deterministic router selects a Claude alias from the
                task type, its risk and your preferences. No model calls are
                spent on routing.
              </p>
              <FormField
                label="Company intelligence policy"
                className="max-w-sm"
              >
                <SelectField
                  value={data.settings.intelligence}
                  onChange={(event) =>
                    void perform("settings.update", {
                      intelligence: event.target.value,
                    }).catch(() => {})
                  }
                  options={policies}
                />
              </FormField>
            </div>
            <Table className="border-t">
              <TableHeader>
                <TableRow>
                  <TableHead>Model</TableHead>
                  <TableHead>Used for</TableHead>
                  <TableHead className="text-right">Completed</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tiers.map((tier) => (
                  <TableRow key={tier.name}>
                    <TableCell className="font-medium">{tier.name}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {tier.use}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {
                        completed.filter(
                          (task) =>
                            task.chosenModel === tier.name.toLowerCase(),
                        ).length
                      }
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Panel>
          <Panel title="Capacity and measurements" bodyClassName="p-4">
            <Facts
              items={[
                {
                  label: "Simultaneous requests",
                  value: `${data.tasks.filter((t) => t.status === "working").length} of ${data.settings.concurrency}`,
                },
                {
                  label: "Queued assignments",
                  value: data.tasks.filter((t) => t.status === "queued").length,
                },
                { label: "Subscription remaining", value: "Unavailable" },
                {
                  label: "Provider billing setting",
                  value: data.settings.billingConfirmed
                    ? "Founder confirmed"
                    : "Not confirmed",
                },
                {
                  label: "Command compression",
                  value: "Not in use (text-only runtime)",
                },
                { label: "AI token savings", value: "Not measured" },
              ]}
            />
            <p className="mt-4 border-t pt-3 text-xs text-muted-foreground">
              Remaining subscription capacity is unavailable. Scheduling uses
              configured concurrency and observed runtime limits. Simulation is
              excluded from genuine execution evidence.
            </p>
          </Panel>
        </div>
        <Panel title="Token use" bodyClassName="p-4">
          <UsageView
            usage={usage}
            person={(id) => {
              const employee = data.employees.find((item) => item.id === id);
              return {
                name: employee?.name ?? "Unavailable employee",
                avatar: <Avatar employee={employee} size={24} />,
              };
            }}
          />
          <p className="mt-4 border-t pt-3 text-xs text-muted-foreground">
            All work so far, finished work included. Counts come from
            Claude&rsquo;s own results.
          </p>
        </Panel>
        <Panel
          title="Routing history"
          description={
            routed.length
              ? `Latest ${plural(routed.length, "decision")}`
              : undefined
          }
        >
          {routed.length ? (
            <ul className="divide-y">
              {routed.map((task) => (
                <li
                  key={task.id}
                  className="flex items-start justify-between gap-4 px-4 py-2.5"
                >
                  <div className="min-w-0">
                    <Link
                      href={recordHref("task", task.id)}
                      className="font-medium hover:underline"
                    >
                      {plainTitle(task.title)}
                    </Link>
                    <p className="text-muted-foreground">
                      {task.routingReason}
                    </p>
                  </div>
                  <Badge className="capitalize">{task.chosenModel}</Badge>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={Route}
              title="No model decisions yet"
              description="Decisions appear when the worker picks up an assignment."
            />
          )}
        </Panel>
      </div>
    </>
  );
}

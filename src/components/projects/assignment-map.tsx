"use client";

import Link from "next/link";
import type { Employee, Project, Workflow } from "@/lib/contracts";
import { planAssignments, sectionRules } from "@/lib/project-brief";
import { recordHref } from "@/lib/workspace-search";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Panel } from "../common/layout";
import { IssueList } from "./issue-list";

/** Who writes which section in this run, shown before it can be started. */
export function AssignmentMap({
  project,
  workflow,
  employees,
  blocker,
}: {
  project: Project;
  workflow: Pick<Workflow, "nodes" | "edges">;
  employees: Employee[];
  blocker: string;
}) {
  if (!project.brief) return null;
  const { rows, issues } = planAssignments(project.brief, workflow, employees);
  const problems = [...issues, ...(blocker ? [blocker] : [])];
  return (
    <Panel
      aria-label="Assignment map"
      title="Assignment map"
      description={`Project brief version ${project.brief.version}`}
      actions={
        <Link
          href={`${recordHref("project", project.id)}#project-brief`}
          className="text-sm text-link hover:underline"
        >
          Edit brief
        </Link>
      }
    >
      {problems.length > 0 && (
        <div className="p-3">
          <IssueList title="Correct these before starting" issues={problems} />
        </div>
      )}
      {rows.length > 0 && (
        <Table aria-label="Section owners">
          <TableHeader>
            <TableRow>
              <TableHead>Section</TableHead>
              <TableHead>Owner</TableHead>
              <TableHead>Production stage</TableHead>
              <TableHead>Checked before review</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(({ section, stage }, index) => (
              <TableRow key={index}>
                <TableHead
                  scope="row"
                  className="h-auto bg-transparent py-2 text-sm whitespace-normal text-foreground"
                >
                  {section.title || "Untitled section"}
                  <span className="block font-mono text-xs font-normal text-muted-foreground">
                    {section.id || "No ID"}
                  </span>
                </TableHead>
                <TableCell>
                  {employees.find((e) => e.id === section.ownerId)?.name ??
                    "No owner"}
                </TableCell>
                <TableCell>{stage?.label ?? "No slot"}</TableCell>
                <TableCell className="text-muted-foreground">
                  {sectionRules(section).join(", ") || "No rules set"}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <p className="border-t px-4 py-2.5 text-xs text-muted-foreground">
        Automatic checks cover word limit, format and headings. Reviewers judge
        evidence and scope. Auditors judge coverage and duplication.
      </p>
    </Panel>
  );
}

"use client";

import { useId, useMemo, useState } from "react";
import { Users } from "lucide-react";
import type { Snapshot } from "@/lib/contracts";
import { assignmentCandidates, canAssignWork } from "@/lib/assignment-matching";
import { Avatar } from "../avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField, SelectField } from "../common/form";

export function AssignmentRouting({
  data,
  initialAssignee,
}: {
  data: Snapshot;
  initialAssignee?: string;
}) {
  const [assignee, setAssignee] = useState(initialAssignee ?? "");
  const [skillsText, setSkillsText] = useState("");
  const skillsId = useId();
  const explanationId = useId();
  const skills = useMemo(
    () =>
      skillsText
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean),
    [skillsText],
  );
  const eligible = useMemo(
    () => data.employees.filter(canAssignWork),
    [data.employees],
  );
  const matches = useMemo(
    () => assignmentCandidates(data.employees, data.tasks, skills),
    [data.employees, data.tasks, skills],
  );
  const chosen = data.employees.find((employee) => employee.id === assignee);
  const automatic = matches[0];
  const match = assignee
    ? matches.find(({ employee }) => employee.id === assignee)
    : automatic;
  const prefix = skillsText.slice(0, skillsText.lastIndexOf(",") + 1).trim();
  const completedSkills = prefix
    .toLowerCase()
    .split(",")
    .map((skill) => skill.trim());
  const catalog = Array.from(
    new Set(
      chosen ? chosen.skills : eligible.flatMap((employee) => employee.skills),
    ),
  )
    .filter((skill) => !completedSkills.includes(skill.toLowerCase()))
    .sort((a, b) => a.localeCompare(b));
  const missing = chosen
    ? skills.filter(
        (skill) =>
          !chosen.skills.some(
            (known) => known.toLowerCase() === skill.toLowerCase(),
          ),
      )
    : [];
  let explanation: string;
  if (match) {
    const queue = `${match.workload} queued or working ${match.workload === 1 ? "assignment" : "assignments"}`;
    explanation = `${skills.length ? "Matches all required skills" : assignee ? "Ready to take work" : "Lightest eligible workload"}. ${queue}.`;
  } else if (assignee) {
    explanation =
      chosen && canAssignWork(chosen)
        ? `${chosen.name}’s configured skills do not include ${missing.join(", ")}.`
        : "This colleague is unavailable for new assignments.";
  } else {
    explanation = skills.length
      ? "No ready employee matches all required skills."
      : "No employee is ready to take work.";
  }

  return (
    <div className="space-y-3">
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <FormField label="Assign to">
          <SelectField
            name="employeeId"
            aria-invalid={assignee && !match ? true : undefined}
            aria-describedby={explanationId}
            value={assignee}
            onChange={(event) => setAssignee(event.target.value)}
          >
            <option value="">Automatically match skills</option>
            {assignee && !eligible.some((item) => item.id === assignee) && (
              <option value={assignee}>
                {chosen?.name ?? assignee} (unavailable)
              </option>
            )}
            {eligible.map((employee) => (
              <option key={employee.id} value={employee.id}>
                {employee.name}, {employee.designation}
              </option>
            ))}
          </SelectField>
        </FormField>
        <FormField label="Required skills" help="Separate skills with commas.">
          <Input
            name="skills"
            list={skillsId}
            placeholder="e.g. evaluation, research"
            value={skillsText}
            onChange={(event) => setSkillsText(event.target.value)}
          />
        </FormField>
        <datalist id={skillsId}>
          {catalog.map((skill) => (
            <option key={skill} value={prefix ? `${prefix} ${skill}` : skill} />
          ))}
        </datalist>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-muted px-3 py-2.5">
        <div
          className="flex min-w-0 items-center gap-3"
          role="status"
          aria-label="Assignee preview"
          aria-atomic="true"
        >
          {match ? (
            <span aria-hidden="true">
              <Avatar employee={match.employee} size={32} />
            </span>
          ) : (
            <Users className="size-5" aria-hidden="true" />
          )}
          <div className="min-w-0 text-sm">
            <span className="text-muted-foreground">
              {assignee ? "Selected assignee" : "Current automatic match"}:
            </span>{" "}
            <strong className="font-medium">
              {match?.employee.name ?? chosen?.name ?? "No match"}
            </strong>
            <p className="text-xs text-muted-foreground" id={explanationId}>
              {explanation}
            </p>
          </div>
        </div>
        {!match && assignee && automatic && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setAssignee("")}
          >
            Use automatic match
          </Button>
        )}
      </div>
    </div>
  );
}

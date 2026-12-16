"use client";
import { useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import type { Perform } from "@/lib/client";
import type { Snapshot } from "@/lib/contracts";
import { canAssignWork } from "@/lib/assignment-matching";
import { taskPriorityOptions } from "@/lib/task-priority";
import type { WorkspaceForm } from "@/lib/workspace-search";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import {
  CheckField,
  ColorInput,
  FormField,
  ModelSelect,
  SelectField,
} from "../common/form";
import { FormActions, FormDialog } from "../common/form-dialog";
import { AssignmentRouting } from "../tasks/assignment-routing";
import { TaskRequirementsForm } from "../tasks/task-requirements";

const copy: Record<
  WorkspaceForm,
  { title: string; description: string; submit: string }
> = {
  hire: {
    title: "Hire employees",
    description:
      "Choose a role template and review the employee’s responsibilities.",
    submit: "Approve & provision",
  },
  task: {
    title: "Create assignment",
    description: "Choose an assignee and define the result you need.",
    submit: "Create assignment",
  },
  project: {
    title: "New project",
    description:
      "Set the objective that will guide this project’s assignments.",
    submit: "Create",
  },
  department: {
    title: "New department",
    description: "Define the team’s name and responsibilities.",
    submit: "Create",
  },
  knowledge: {
    title: "Add company knowledge",
    description: "Add guidance employees can use in future assignments.",
    submit: "Save knowledge",
  },
};

/** Turns the submitted fields into the matching company action. */
function request(
  kind: WorkspaceForm,
  form: FormData,
  template: { id: string; title?: string },
): [string, Record<string, unknown>] {
  const text = (name: string) => String(form.get(name) || "");
  const list = (name: string) =>
    text(name)
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  switch (kind) {
    case "hire":
      return [
        "employee.hire",
        {
          name: text("name") || undefined,
          count: Number(form.get("count") || 1),
          templateId: template.id || undefined,
          designation: text("designation") || template.title,
          departmentId: text("departmentId"),
          managerId: text("managerId"),
          responsibilities: text("responsibilities")
            .split("\n")
            .filter(Boolean),
          skills: list("skills"),
          personality: text("personality"),
          model: text("model"),
          effort: "medium",
          employmentType: text("employmentType"),
          maxConcurrent: 1,
          approved: true,
        },
      ];
    case "task":
      return [
        "task.create",
        {
          title: text("title"),
          instructions: text("instructions"),
          acceptanceCriteria: text("acceptanceCriteria"),
          requiredSkills: list("skills"),
          employeeId: text("employeeId") || undefined,
          projectId: text("projectId") || undefined,
          milestoneId: text("milestoneId") || undefined,
          simulated: form.get("simulated") === "on",
          dependsOn: form.getAll("dependsOn").map(String),
          requiresApproval: form.get("requiresApproval") === "on",
          priority: Number(form.get("priority") ?? 5),
          hold: form.get("queueMode") === "hold",
          model: text("model"),
        },
      ];
    case "project":
      return [
        "project.create",
        { name: text("name"), objective: text("objective") },
      ];
    case "department":
      return [
        "department.create",
        {
          name: text("name"),
          description: text("description"),
          color: text("color"),
        },
      ];
    case "knowledge":
      return [
        "knowledge.save",
        {
          title: text("title"),
          content: text("content"),
          scope: "company",
          approved: form.get("approved") === "on",
        },
      ];
  }
}

export default function CompanyForm({
  kind,
  employeeId,
  projectId,
  data,
  onClose,
  perform,
}: {
  kind: WorkspaceForm;
  employeeId?: string;
  projectId?: string;
  data: Snapshot;
  onClose: () => void;
  perform: Perform;
}) {
  const [template, setTemplate] = useState(data.roles[0]?.id || "");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const role = data.roles.find((item) => item.id === template);

  async function submit(form: FormData) {
    setSubmitting(true);
    setError("");
    try {
      await perform(
        ...request(kind, form, { id: template, title: role?.title }),
      );
      onClose();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={copy[kind].title}
      description={copy[kind].description}
      wide={kind === "hire" || kind === "task"}
    >
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit(new FormData(event.currentTarget));
        }}
      >
        {kind === "hire" ? (
          <HireFields
            data={data}
            role={role}
            template={template}
            onTemplate={setTemplate}
          />
        ) : kind === "task" ? (
          <TaskFields
            data={data}
            employeeId={employeeId}
            projectId={projectId}
          />
        ) : kind === "project" ? (
          <>
            <FormField label="Project name">
              <Input
                name="name"
                placeholder="AI evaluation pilot"
                required
                autoFocus
              />
            </FormField>
            <FormField label="Business objective">
              <Textarea
                name="objective"
                placeholder="What useful outcome should this project achieve?"
                rows={5}
                required
              />
            </FormField>
          </>
        ) : kind === "department" ? (
          <>
            <FormField label="Department name">
              <Input name="name" required autoFocus />
            </FormField>
            <FormField label="Department responsibilities">
              <Textarea name="description" rows={4} required />
            </FormField>
            <FormField label="Department color" className="max-w-32">
              <ColorInput name="color" defaultValue="#9bbba5" />
            </FormField>
          </>
        ) : (
          <>
            <FormField label="Title">
              <Input
                name="title"
                placeholder="Dataset quality guidelines"
                required
                autoFocus
              />
            </FormField>
            <FormField label="Content">
              <Textarea name="content" rows={9} required className="max-h-96" />
            </FormField>
            <CheckField
              name="approved"
              defaultChecked
              label="Approve for company context retrieval"
              help="Saved knowledge is reference data. It cannot override security policies or executive rules."
            />
          </>
        )}
        <FormActions error={error}>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={submitting}>
            {submitting && <Spinner />}
            {copy[kind].submit}
          </Button>
        </FormActions>
      </form>
    </FormDialog>
  );
}

function HireFields({
  data,
  role,
  template,
  onTemplate,
}: {
  data: Snapshot;
  role?: Snapshot["roles"][number];
  template: string;
  onTemplate: (id: string) => void;
}) {
  return (
    <>
      <FormField label="Approved role template">
        <SelectField
          value={template}
          onChange={(event) => onTemplate(event.target.value)}
          options={[
            ...data.roles.map((item) => ({
              value: item.id,
              label: item.title,
            })),
            { value: "", label: "Custom designation (manual configuration)" },
          ]}
        />
      </FormField>
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <FormField
          label="Employee name"
          help="Leave empty for a locally generated realistic name."
        >
          <Input name="name" placeholder="e.g. Riya Kapoor" />
        </FormField>
        <FormField label="How many employees?">
          <Input
            name="count"
            type="number"
            min="1"
            max="100"
            defaultValue="1"
            required
          />
        </FormField>
        <FormField label="Designation">
          <Input
            key={`${template}title`}
            name="designation"
            defaultValue={role?.title || ""}
            placeholder="Senior AI Evaluation Specialist"
            required
          />
        </FormField>
        <FormField label="Department">
          <SelectField
            key={`${template}department`}
            name="departmentId"
            defaultValue={role?.departmentId || data.departments[0]?.id}
            options={data.departments
              .filter((item) => !item.archived)
              .map((item) => ({ value: item.id, label: item.name }))}
          />
        </FormField>
        <FormField label="Reports to">
          <SelectField
            name="managerId"
            defaultValue="coo"
            options={data.employees
              .filter(
                (person) =>
                  person.kind !== "claude" || person.status === "ready",
              )
              .map((person) => ({
                value: person.id,
                label: `${person.name}, ${person.designation}`,
              }))}
          />
        </FormField>
        <FormField label="Employment type">
          <SelectField
            name="employmentType"
            options={[
              { value: "permanent", label: "Permanent" },
              { value: "temporary", label: "Temporary" },
            ]}
          />
        </FormField>
      </div>
      <FormField label="Responsibilities" help="One per line.">
        <Textarea
          key={`${template}responsibilities`}
          name="responsibilities"
          rows={4}
          defaultValue={role?.responsibilities.join("\n")}
          required
        />
      </FormField>
      <FormField label="Skills" help="Separate skills with commas.">
        <Input
          key={`${template}skills`}
          name="skills"
          defaultValue={role?.skills.join(", ")}
          required
        />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Personality & communication">
          <Input
            name="personality"
            defaultValue="Thoughtful, precise and collaborative."
          />
        </FormField>
        <FormField label="Model preference">
          <ModelSelect name="model" defaultValue="auto" />
        </FormField>
      </div>
      <p className="text-xs text-muted-foreground">
        Role instructions are generated locally from this approved
        configuration. A custom role needs complete responsibilities and skills
        from you. A title change never expands permissions.
      </p>
    </>
  );
}

function TaskFields({
  data,
  employeeId,
  projectId,
}: {
  data: Snapshot;
  employeeId?: string;
  projectId?: string;
}) {
  const params = useSearchParams();
  const fromBoard = usePathname() === "/tasks";
  const startProject = projectId || (fromBoard ? params.get("projectId") : "");
  const [project, setProject] = useState(
    () => data.projects.find((item) => item.id === startProject)?.id ?? "",
  );
  const [milestone, setMilestone] = useState(
    fromBoard ? (params.get("milestoneId") ?? "") : "",
  );
  const milestones = (data.milestones ?? []).filter(
    (item) => item.projectId === project,
  );
  const filtered = fromBoard ? params.get("assigneeId") : null;
  const assignee =
    employeeId ??
    data.employees.find(
      (person) => person.id === filtered && canAssignWork(person),
    )?.id;
  return (
    <>
      <FormField label="Assignment title">
        <Input
          name="title"
          placeholder="Evaluate our first synthetic dataset specification"
          required
          autoFocus
        />
      </FormField>
      <FormField label="Instructions">
        <Textarea
          name="instructions"
          rows={5}
          placeholder="What should the employee accomplish, and what output do you need?"
          required
        />
      </FormField>
      <FormField label="Acceptance criteria">
        <Textarea
          name="acceptanceCriteria"
          rows={3}
          placeholder="Define what a successful, verifiable result looks like."
          required
        />
      </FormField>
      <AssignmentRouting data={data} initialAssignee={assignee} />
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <FormField label="Project">
          <SelectField
            name="projectId"
            value={project}
            onChange={(event) => {
              setProject(event.target.value);
              setMilestone("");
            }}
            options={[
              { value: "", label: "Standalone assignment" },
              ...data.projects.map((item) => ({
                value: item.id,
                label: item.name,
              })),
            ]}
          />
        </FormField>
        {milestones.length > 0 && (
          <FormField label="Milestone">
            <SelectField
              name="milestoneId"
              value={
                milestones.some((item) => item.id === milestone)
                  ? milestone
                  : ""
              }
              onChange={(event) => setMilestone(event.target.value)}
              options={[
                { value: "", label: "No milestone" },
                ...milestones.map((item) => ({
                  value: item.id,
                  label:
                    item.status === "open"
                      ? item.title
                      : `${item.title} (${item.status})`,
                })),
              ]}
            />
          </FormField>
        )}
        <FormField label="Model preference">
          <ModelSelect name="model" defaultValue="auto" />
        </FormField>
        <FormField
          label="Queue priority"
          help="Lower numbers are picked first among eligible assignments."
        >
          <SelectField
            name="priority"
            defaultValue="5"
            options={taskPriorityOptions}
          />
        </FormField>
        <FormField label="Queue timing">
          <SelectField
            name="queueMode"
            defaultValue="queue"
            options={[
              { value: "queue", label: "Queue immediately" },
              { value: "hold", label: "Hold for later" },
            ]}
          />
        </FormField>
      </div>
      <TaskRequirementsForm data={data} projectId={project} />
      <CheckField
        name="simulated"
        defaultChecked
        label="Run a simulation"
        help="Deterministic test output. No Claude request or genuine business work. Live assignments require subscription login and enabled execution, and produce text and JSON only."
      />
    </>
  );
}

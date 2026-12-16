"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { action } from "@/lib/client";
import type { Employee, Project } from "@/lib/contracts";
import {
  briefIssues,
  FORMAT_LABELS,
  sectionRules,
  type BriefContent,
  type BriefSection,
} from "@/lib/project-brief";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { confirmAction } from "../common/confirm";
import { FormField, SelectField } from "../common/form";
import { FormActions, FormDialog } from "../common/form-dialog";
import { Facts, Panel } from "../common/layout";
import { StatusBadge } from "../common/status";
import { IssueList } from "./issue-list";

const MAX_SECTIONS = 12;

export default function ProjectBriefPanel({
  project,
  employees,
}: {
  project: Project;
  employees: Employee[];
}) {
  const [editing, setEditing] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const { brief } = project;
  const issues = brief ? briefIssues(brief, employees) : [];
  return (
    <Panel
      id="project-brief"
      className="scroll-mt-20"
      title="Project brief"
      actions={
        <>
          {brief && (
            <StatusBadge tone={issues.length ? "warn" : "neutral"}>
              {issues.length ? "Incomplete" : "Complete"}, version{" "}
              {brief.version}
            </StatusBadge>
          )}
          <Button
            ref={opener}
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setEditing(true)}
          >
            {brief ? <Pencil aria-hidden /> : <Plus aria-hidden />}
            {brief ? "Edit brief" : "Add brief"}
          </Button>
        </>
      }
      bodyClassName="p-4"
    >
      {brief ? (
        <div className="space-y-4">
          {issues.length > 0 && (
            <IssueList
              title="Complete these before starting a run"
              issues={issues}
            />
          )}
          <Facts
            className="max-w-[100ch] max-sm:grid-cols-1 max-sm:gap-y-1 max-sm:[&_dd]:mb-3"
            items={[
              { label: "Goal", value: brief.goal || "Not set" },
              {
                label: "Allowed input and evidence",
                value: (
                  <p className="max-h-48 overflow-y-auto whitespace-pre-wrap">
                    {brief.evidence || "Not set"}
                  </p>
                ),
              },
              { label: "Deliverable", value: brief.deliverable || "Not set" },
              {
                label: "Pass criteria",
                value: brief.passCriteria || "Not set",
              },
            ]}
          />
          {brief.sections.length > 0 && (
            <ul className="divide-y border-y" aria-label="Sections">
              {brief.sections.map((section, index) => (
                <li
                  key={index}
                  className="grid gap-x-4 gap-y-0.5 py-2 sm:grid-cols-[1fr_1fr_2fr]"
                >
                  <span className="font-medium">
                    {section.title || "Untitled section"}
                  </span>
                  <span>
                    {employees.find((e) => e.id === section.ownerId)?.name ??
                      "No owner"}
                  </span>
                  <span className="text-muted-foreground">
                    {sectionRules(section).join(", ") || "No rules set"}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-muted-foreground">
            Workflow runs for this project use this brief. Check the assignment
            map in{" "}
            <Link href="/workflows" className="text-link underline">
              Workflow Studio
            </Link>{" "}
            before starting one.
          </p>
        </div>
      ) : (
        <p className="max-w-[75ch] text-muted-foreground">
          Optional. Split the deliverable into named sections with one owner
          each, so producers in a workflow run never choose the same part.
        </p>
      )}
      {editing && (
        <BriefEditor
          project={project}
          employees={employees}
          onClose={() => {
            setEditing(false);
            requestAnimationFrame(() =>
              opener.current?.focus({ preventScroll: true }),
            );
          }}
        />
      )}
    </Panel>
  );
}

const slug = (title: string) =>
  title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 40)
    .replace(/^-|-$/g, "");
/** Form state keeps raw text, so typing a heading never loses a space or line. */
interface DraftSection {
  key: number;
  id: string;
  /** The ID follows the title until someone edits it. */
  ownId: boolean;
  title: string;
  scope: string;
  ownerId: string;
  maxWords: string;
  format: string;
  headings: string;
}
const toDraft = (section: BriefSection, key: number): DraftSection => ({
  key,
  id: section.id,
  ownId: true,
  title: section.title,
  scope: section.scope,
  ownerId: section.ownerId ?? "",
  maxWords: section.maxWords?.toString() ?? "",
  format: section.format ?? "",
  headings: section.requiredHeadings?.join("\n") ?? "",
});
function toSection(draft: DraftSection): BriefSection {
  const headings = draft.headings
    .split("\n")
    .map((heading) => heading.replace(/^\s*#+\s*/, "").trim())
    .filter(Boolean);
  return {
    id: draft.id.trim(),
    title: draft.title.trim(),
    scope: draft.scope.trim(),
    ...(draft.ownerId && { ownerId: draft.ownerId }),
    ...(draft.maxWords && { maxWords: Number(draft.maxWords) }),
    ...(draft.format && { format: draft.format as BriefSection["format"] }),
    ...(headings.length > 0 && { requiredHeadings: headings }),
  };
}

function BriefEditor({
  project,
  employees,
  onClose,
}: {
  project: Project;
  employees: Employee[];
  onClose: () => void;
}) {
  // Keep the version that was opened. A newer save elsewhere must be refused.
  const [opened] = useState(project.brief);
  const [text, setText] = useState({
    goal: opened?.goal ?? "",
    evidence: opened?.evidence ?? "",
    deliverable: opened?.deliverable ?? "",
    passCriteria: opened?.passCriteria ?? "",
  });
  const [sections, setSections] = useState<DraftSection[]>(
    () => opened?.sections.map(toDraft) ?? [],
  );
  const nextKey = useRef(sections.length);
  const [changed, setChanged] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const content: BriefContent = { ...text, sections: sections.map(toSection) };
  const issues = briefIssues(content, employees);
  const owners = employees.filter(
    (e) => e.kind === "claude" && e.status === "ready",
  );
  function edit(key: number, change: Partial<DraftSection>) {
    setChanged(true);
    setSections((list) =>
      list.map((section) =>
        section.key === key ? { ...section, ...change } : section,
      ),
    );
  }
  async function close() {
    if (lock.current) return;
    if (
      !changed ||
      (await confirmAction({
        title: "Discard the unsaved changes?",
        description: "This brief goes back to its last saved version.",
        action: "Discard changes",
        destructive: true,
      }))
    )
      onClose();
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await action("project.brief", {
        projectId: project.id,
        expectedVersion: opened?.version ?? 0,
        brief: confirmRemove ? null : content,
      });
      onClose();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "The project brief could not be saved.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const field = (
    key: keyof typeof text,
    label: string,
    hint: string,
    maxLength: number,
  ) => (
    <FormField label={label} help={hint}>
      <Textarea
        rows={2}
        className="max-h-60"
        maxLength={maxLength}
        value={text[key]}
        onChange={(event) => {
          setChanged(true);
          setText({ ...text, [key]: event.target.value });
        }}
      />
    </FormField>
  );
  return (
    <FormDialog
      open
      wide
      onOpenChange={(open) => {
        if (!open) void close();
      }}
      title={
        confirmRemove
          ? "Remove project brief?"
          : opened
            ? "Edit project brief"
            : "Add project brief"
      }
      description={
        confirmRemove
          ? "New runs for this project will use its objective only. Runs already started keep their copy."
          : "Changes apply to new runs. Runs already started keep the version they began with."
      }
    >
      <form onSubmit={submit} aria-busy={busy || undefined}>
        <fieldset
          className="space-y-4"
          disabled={busy || confirmRemove}
          hidden={confirmRemove}
        >
          {field("goal", "Goal", "What this work should achieve.", 2000)}
          {field(
            "evidence",
            "Allowed input and evidence",
            "Paste the facts producers may use. They have no web or file access.",
            12000,
          )}
          {field(
            "deliverable",
            "Deliverable",
            "What the finished set of files should be.",
            2000,
          )}
          {field(
            "passCriteria",
            "Pass criteria",
            "What reviewers and auditors judge the work against.",
            4000,
          )}
          <div className="border-t pt-4">
            <h3 className="text-sm font-semibold">Sections</h3>
            <p className="text-xs text-muted-foreground">
              One section for each production slot in the workflow, each with
              its own owner.
            </p>
          </div>
          {sections.map((section, index) => (
            <fieldset
              key={section.key}
              className="relative space-y-4 rounded-lg border p-4"
            >
              <legend className="px-1 text-sm font-medium">
                Section {index + 1}
              </legend>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute top-0 right-2 z-10"
                aria-label={`Remove section ${index + 1}`}
                title="Remove section"
                onClick={() => {
                  setChanged(true);
                  setSections((list) =>
                    list.filter((item) => item.key !== section.key),
                  );
                }}
              >
                <Trash2 aria-hidden />
              </Button>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Title">
                  <Input
                    value={section.title}
                    maxLength={120}
                    onChange={(event) =>
                      edit(section.key, {
                        title: event.target.value,
                        ...(!section.ownId && {
                          id: slug(event.target.value),
                        }),
                      })
                    }
                  />
                </FormField>
                <FormField label="Section ID">
                  <Input
                    value={section.id}
                    maxLength={40}
                    onChange={(event) =>
                      edit(section.key, {
                        id: event.target.value,
                        ownId: true,
                      })
                    }
                  />
                </FormField>
              </div>
              <FormField
                label="Scope"
                help="What belongs in this section and nowhere else."
              >
                <Textarea
                  rows={2}
                  maxLength={1000}
                  value={section.scope}
                  onChange={(event) =>
                    edit(section.key, { scope: event.target.value })
                  }
                />
              </FormField>
              <div className="grid gap-4 sm:grid-cols-3">
                <FormField label="Owner">
                  <SelectField
                    value={section.ownerId}
                    onChange={(event) =>
                      edit(section.key, { ownerId: event.target.value })
                    }
                  >
                    <option value="">Choose an owner</option>
                    {section.ownerId &&
                      !owners.some((e) => e.id === section.ownerId) && (
                        <option value={section.ownerId}>
                          {employees.find((e) => e.id === section.ownerId)
                            ?.name ?? section.ownerId}{" "}
                          (not ready)
                        </option>
                      )}
                    {owners.map((employee) => (
                      <option key={employee.id} value={employee.id}>
                        {employee.name}
                      </option>
                    ))}
                  </SelectField>
                </FormField>
                <FormField label="Maximum words">
                  <Input
                    type="number"
                    min={1}
                    max={20000}
                    step={1}
                    placeholder="No limit"
                    value={section.maxWords}
                    onChange={(event) =>
                      edit(section.key, { maxWords: event.target.value })
                    }
                  />
                </FormField>
                <FormField label="Format">
                  <SelectField
                    value={section.format}
                    onChange={(event) =>
                      edit(section.key, { format: event.target.value })
                    }
                    options={[
                      { value: "", label: "Any" },
                      ...Object.entries(FORMAT_LABELS).map(
                        ([value, label]) => ({ value, label }),
                      ),
                    ]}
                  />
                </FormField>
              </div>
              <FormField
                label="Required headings"
                help="One per line. Leave empty if any structure is fine."
              >
                <Textarea
                  rows={2}
                  value={section.headings}
                  onChange={(event) =>
                    edit(section.key, { headings: event.target.value })
                  }
                />
              </FormField>
            </fieldset>
          ))}
          <Button
            type="button"
            variant="outline"
            disabled={sections.length >= MAX_SECTIONS}
            onClick={() => {
              setChanged(true);
              const key = nextKey.current++;
              setSections((list) => [
                ...list,
                {
                  ...toDraft({ id: "", title: "", scope: "" }, key),
                  ownId: false,
                },
              ]);
            }}
          >
            <Plus aria-hidden /> Add section
          </Button>
          {changed && issues.length > 0 && (
            <IssueList
              title="Complete these before starting a run"
              issues={issues}
            />
          )}
        </fieldset>
        <FormActions
          error={error}
          note={
            opened && !confirmRemove ? (
              <Button
                type="button"
                variant="destructive"
                disabled={busy}
                onClick={() => {
                  setError("");
                  setConfirmRemove(true);
                }}
              >
                Remove brief…
              </Button>
            ) : undefined
          }
        >
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => {
              if (confirmRemove) {
                setConfirmRemove(false);
                setError("");
              } else void close();
            }}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant={confirmRemove ? "destructive" : "default"}
            disabled={busy}
          >
            {busy ? "Saving…" : confirmRemove ? "Remove brief" : "Save brief"}
          </Button>
        </FormActions>
      </form>
    </FormDialog>
  );
}

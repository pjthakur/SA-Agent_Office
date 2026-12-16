"use client";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { Employee, Snapshot, TemporaryRole } from "@/lib/contracts";
import { dateLong } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { confirmAction } from "../common/confirm";
import { CheckField, FormField, SelectField } from "../common/form";
import { FormActions, FormDialog } from "../common/form-dialog";
import { Panel } from "../common/layout";
import type { Perform } from "@/lib/client";

export default function EmployeeAdministration({
  employee: e,
  data,
  perform,
}: {
  employee: Employee;
  data: Snapshot;
  perform: Perform;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  if (e.kind !== "claude") return null;
  const updateRoles = (temporaryRoles: TemporaryRole[]) =>
    perform("employee.update", { id: e.id, temporaryRoles });

  async function togglePermission(enabled: boolean) {
    if (
      !enabled &&
      !(await confirmAction({
        title: "Revoke text output?",
        description:
          "Active and queued assignments using this permission will stop.",
        action: "Revoke permission",
        destructive: true,
      }))
    )
      return;
    void perform("employee.update", {
      id: e.id,
      permissions: enabled ? ["text_output"] : [],
      approvePermissions: enabled,
      approved: true,
    }).catch(() => {});
  }
  async function resetMemory() {
    if (
      await confirmAction({
        title: "Reset employee memory?",
        description: "Task and configuration history will remain intact.",
        action: "Reset memory",
        destructive: true,
      })
    )
      void perform("employee.update", { id: e.id, resetMemory: true }).catch(
        () => {},
      );
  }

  return (
    <>
      <Panel
        className="lg:col-start-1 lg:row-span-2 lg:row-start-2"
        title="Temporary project roles"
        actions={
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setOpen(true);
              setError("");
            }}
          >
            <Plus /> Add role
          </Button>
        }
      >
        <p className="px-4 pt-3 pb-3 text-muted-foreground">
          {e.temporaryRoles.length
            ? "Project instructions add to the permanent designation. Expired roles are left out of new assignments."
            : "No temporary responsibilities assigned. A role adds instructions for one project only."}
        </p>
        {e.temporaryRoles.length > 0 && (
          <ul className="divide-y border-t">
            {e.temporaryRoles.map((role) => (
              <li key={role.id} className="flex items-start gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{role.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {data.projects.find((p) => p.id === role.projectId)?.name ??
                      "Unavailable project"}
                    ,{" "}
                    {role.expiresAt
                      ? `until ${dateLong(role.expiresAt)}`
                      : "until removed"}
                  </p>
                  <p className="mt-1 wrap-anywhere">{role.instructions}</p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove temporary role ${role.title}`}
                  onClick={() =>
                    void updateRoles(
                      e.temporaryRoles.filter((item) => item.id !== role.id),
                    ).catch(() => {})
                  }
                >
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel
        title="Execution permissions"
        className="lg:col-start-2"
        bodyClassName="space-y-4 p-4"
      >
        <p className="text-muted-foreground">
          This reviewed adapter supports text output only. A job title never
          grants shell, browsing or management access.
        </p>
        <CheckField
          label="Text deliverable generation"
          checked={e.permissions.includes("text_output")}
          onCheckedChange={(value) => void togglePermission(value === true)}
        />
        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          <p className="text-xs text-muted-foreground">
            Memory can be reset while preserving work history.
          </p>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void resetMemory()}
          >
            Reset memory
          </Button>
        </div>
      </Panel>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title="Assign a temporary responsibility"
        description="The role applies only to matching project assignments."
      >
        <form
          className="space-y-4"
          onSubmit={async (event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            const expiry = String(form.get("expiresAt") || "");
            try {
              await updateRoles([
                ...e.temporaryRoles,
                {
                  id: crypto.randomUUID(),
                  projectId: String(form.get("projectId")),
                  title: String(form.get("title")),
                  instructions: String(form.get("instructions")),
                  ...(expiry
                    ? { expiresAt: new Date(expiry).toISOString() }
                    : {}),
                },
              ]);
              setOpen(false);
            } catch (cause) {
              setError((cause as Error).message);
            }
          }}
        >
          <FormField label="Project">
            <SelectField
              name="projectId"
              required
              options={
                data.projects.length
                  ? data.projects.map((p) => ({ value: p.id, label: p.name }))
                  : [{ value: "", label: "Create a project first" }]
              }
            />
          </FormField>
          <FormField label="Temporary role title">
            <Input name="title" required placeholder="Technical reviewer" />
          </FormField>
          <FormField label="Responsibilities and acceptance criteria">
            <Textarea name="instructions" required rows={5} />
          </FormField>
          <FormField label="Expiry date" help="Optional.">
            <Input name="expiresAt" type="datetime-local" />
          </FormField>
          <FormActions error={error}>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button disabled={!data.projects.length}>
              Approve project role
            </Button>
          </FormActions>
        </form>
      </FormDialog>
    </>
  );
}

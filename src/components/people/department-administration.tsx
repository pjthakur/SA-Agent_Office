"use client";
import { useState } from "react";
import { Settings2 } from "lucide-react";
import type { Perform } from "@/lib/client";
import type { Snapshot } from "@/lib/contracts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { confirmAction } from "../common/confirm";
import { CheckField, ColorInput, FormField, SelectField } from "../common/form";
import { FormActions, FormDialog } from "../common/form-dialog";

export default function DepartmentAdministration({
  data,
  perform,
}: {
  data: Snapshot;
  perform: Perform;
}) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(data.departments[0]?.id);
  const [error, setError] = useState("");
  const current = data.departments.filter((item) => !item.archived);
  const department = data.departments.find((item) => item.id === selected);

  async function save(form: FormData) {
    if (!department) return;
    const archived = form.get("archived") === "on";
    if (
      archived &&
      !(await confirmAction({
        title: `Archive ${department.name}?`,
        description:
          "Its employees move to the selected department. Existing task configurations are preserved.",
        action: "Archive department",
        destructive: true,
      }))
    )
      return;
    try {
      await perform("department.update", {
        id: department.id,
        name: String(form.get("name")),
        description: String(form.get("description")),
        color: String(form.get("color")),
        headId: String(form.get("headId")),
        archived,
        transferToId: String(form.get("transferToId")) || undefined,
      });
      setOpen(false);
    } catch (cause) {
      setError((cause as Error).message);
    }
  }

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Settings2 /> Manage departments
      </Button>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title="Manage departments"
        description="Rename a department, update its responsibilities or merge it into another team."
      >
        <FormField label="Department" className="mb-4">
          <SelectField
            value={selected}
            onChange={(event) => {
              setSelected(event.target.value);
              setError("");
            }}
            options={current.map((item) => ({
              value: item.id,
              label: item.name,
            }))}
          />
        </FormField>
        {department && (
          <form
            key={department.id}
            className="space-y-4 border-t pt-4"
            onSubmit={(event) => {
              event.preventDefault();
              void save(new FormData(event.currentTarget));
            }}
          >
            <FormField label="Department name">
              <Input name="name" defaultValue={department.name} required />
            </FormField>
            <FormField label="Responsibilities">
              <Textarea
                name="description"
                defaultValue={department.description}
                rows={4}
              />
            </FormField>
            <div className="grid gap-4 sm:grid-cols-[1fr_6rem]">
              <FormField label="Department head">
                <SelectField
                  name="headId"
                  defaultValue={department.headId || ""}
                  options={[
                    { value: "", label: "No head selected" },
                    ...data.employees
                      .filter((employee) => employee.status !== "archived")
                      .map((employee) => ({
                        value: employee.id,
                        label: employee.name,
                      })),
                  ]}
                />
              </FormField>
              <FormField label="Color">
                <ColorInput name="color" defaultValue={department.color} />
              </FormField>
            </div>
            {department.id !== "executive" && (
              <>
                <CheckField
                  name="archived"
                  label="Archive or merge this department"
                />
                <FormField label="Transfer active employees to">
                  <SelectField
                    name="transferToId"
                    options={[
                      {
                        value: "",
                        label: "Select a destination if merging",
                      },
                      ...current
                        .filter(
                          (item) =>
                            item.id !== department.id &&
                            item.id !== "executive",
                        )
                        .map((item) => ({ value: item.id, label: item.name })),
                    ]}
                  />
                </FormField>
              </>
            )}
            <FormActions error={error}>
              <Button
                variant="outline"
                type="button"
                onClick={() => setOpen(false)}
              >
                Cancel
              </Button>
              <Button>Save department</Button>
            </FormActions>
          </form>
        )}
      </FormDialog>
    </>
  );
}

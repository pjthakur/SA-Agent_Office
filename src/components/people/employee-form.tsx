"use client";
import { useState } from "react";
import type { Employee, Snapshot } from "@/lib/contracts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  CheckField,
  ColorInput,
  FormField,
  ModelSelect,
  SelectField,
} from "../common/form";
import { FormActions, FormDialog } from "../common/form-dialog";
import type { Perform } from "@/lib/client";

export default function EmployeeForm({
  employee: e,
  data,
  perform,
  open,
  onOpenChange,
}: {
  employee: Employee;
  data: Snapshot;
  perform: Perform;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [error, setError] = useState("");
  async function save(form: FormData) {
    const text = (name: string) => String(form.get(name) ?? "");
    try {
      await perform("employee.update", {
        id: e.id,
        name: form.get("name"),
        designation: form.get("designation"),
        departmentId: form.get("departmentId"),
        managerId: form.get("managerId"),
        responsibilities: text("responsibilities").split("\n").filter(Boolean),
        skills: text("skills")
          .split(",")
          .map((skill) => skill.trim())
          .filter(Boolean),
        instructions: form.get("instructions"),
        model: form.get("model"),
        effort: form.get("effort"),
        maxConcurrent: Number(form.get("maxConcurrent") || e.maxConcurrent),
        approved: true,
        appearance: {
          ...e.appearance,
          shirt: text("shirt"),
          skin: text("skin"),
          hair: text("hair"),
          glasses: form.get("glasses") === "on",
        },
      });
      onOpenChange(false);
    } catch (cause) {
      setError((cause as Error).message);
    }
  }
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        setError("");
        onOpenChange(next);
      }}
      title={`Configure ${e.name}`}
      description="Changes create a new configuration version for later assignments."
      wide
    >
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void save(new FormData(event.currentTarget));
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Employee name">
            <Input name="name" defaultValue={e.name} required />
          </FormField>
          <FormField label="Designation">
            <Input name="designation" defaultValue={e.designation} required />
          </FormField>
          <FormField label="Department">
            <SelectField
              name="departmentId"
              defaultValue={e.departmentId}
              options={data.departments
                .filter((item) => !item.archived)
                .map((item) => ({ value: item.id, label: item.name }))}
            />
          </FormField>
          <FormField label="Reports to">
            <SelectField
              name="managerId"
              defaultValue={e.managerId}
              options={data.employees
                .filter(
                  (item) => item.id !== e.id && item.status !== "archived",
                )
                .map((item) => ({ value: item.id, label: item.name }))}
            />
          </FormField>
          <FormField label="Model preference">
            <ModelSelect name="model" defaultValue={e.model} />
          </FormField>
          <FormField label="Reasoning effort">
            <SelectField
              name="effort"
              defaultValue={e.effort}
              options={[
                { value: "low", label: "Low" },
                { value: "medium", label: "Medium" },
                { value: "high", label: "High" },
              ]}
            />
          </FormField>
          <FormField label="Maximum simultaneous assignments">
            <Input
              name="maxConcurrent"
              type="number"
              min="1"
              max="3"
              defaultValue={e.maxConcurrent}
            />
          </FormField>
        </div>
        <FormField label="Responsibilities" help="One per line.">
          <Textarea
            name="responsibilities"
            defaultValue={e.responsibilities.join("\n")}
            rows={4}
          />
        </FormField>
        <FormField label="Skills" help="Separate skills with commas.">
          <Input name="skills" defaultValue={e.skills.join(", ")} />
        </FormField>
        <FormField
          label="Additional approved role instructions"
          help="The role compiler also updates identity, title, responsibilities and authority boundaries."
        >
          <Textarea
            name="instructions"
            defaultValue={e.instructions}
            rows={6}
            className="max-h-72"
          />
        </FormField>
        <fieldset className="space-y-3">
          <legend className="text-sm font-medium">Appearance</legend>
          <div className="grid grid-cols-3 gap-4">
            <FormField label="Outfit">
              <ColorInput name="shirt" defaultValue={e.appearance.shirt} />
            </FormField>
            <FormField label="Skin tone">
              <ColorInput name="skin" defaultValue={e.appearance.skin} />
            </FormField>
            <FormField label="Hair">
              <ColorInput name="hair" defaultValue={e.appearance.hair} />
            </FormField>
          </div>
          <CheckField
            name="glasses"
            label="Glasses"
            defaultChecked={e.appearance.glasses}
          />
        </fieldset>
        <FormActions
          error={error}
          note="Security revocations apply immediately."
        >
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button>Approve configuration</Button>
        </FormActions>
      </form>
    </FormDialog>
  );
}

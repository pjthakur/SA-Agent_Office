"use client";
import { cloneElement, useId, type ReactElement, type ReactNode } from "react";
import { Search } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { cn } from "@/lib/cn";

/** A label tied to one control, with optional help text. */
export function FormField({
  label,
  help,
  className,
  children,
}: {
  label: ReactNode;
  help?: ReactNode;
  className?: string;
  children: ReactElement<{ id?: string; "aria-describedby"?: string }>;
}) {
  const fallback = useId();
  const id = children.props.id ?? fallback;
  const helpId = `${id}-help`;
  return (
    <Field className={className}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {cloneElement(children, {
        id,
        "aria-describedby": help ? helpId : children.props["aria-describedby"],
      })}
      {help && (
        <FieldDescription id={helpId} className="text-xs">
          {help}
        </FieldDescription>
      )}
    </Field>
  );
}

/** A full-width native select, so phones keep their own picker. */
export function SelectField({
  options,
  className,
  children,
  ...props
}: Omit<React.ComponentProps<typeof NativeSelect>, "size"> & {
  options?: readonly {
    value: string | number;
    label: string;
    disabled?: boolean;
  }[];
}) {
  return (
    <NativeSelect className={cn("w-full", className)} {...props}>
      {children}
      {options?.map((option) => (
        <NativeSelectOption
          key={option.value}
          value={option.value}
          disabled={option.disabled}
        >
          {option.label}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}

/** A compact select for a filter bar. Its label is read aloud, not drawn. */
/** Move to the first filter before the button that clears them disappears. */
export function focusField(button: HTMLElement) {
  button.parentElement
    ?.querySelector<HTMLElement>("input, select, [role=combobox]")
    ?.focus();
}

export function FilterSelect({
  label,
  className,
  ...props
}: React.ComponentProps<typeof SelectField> & { label: string }) {
  return (
    <SelectField
      aria-label={label}
      className={cn("w-auto min-w-36 max-sm:min-w-0 max-sm:flex-1", className)}
      {...props}
    />
  );
}

const models = [
  { value: "auto", label: "Automatic (policy routing)" },
  { value: "haiku", label: "Haiku (efficient)" },
  { value: "sonnet", label: "Sonnet (balanced)" },
  { value: "opus", label: "Opus (advanced)" },
];

export function ModelSelect(
  props: Omit<React.ComponentProps<typeof SelectField>, "options">,
) {
  return <SelectField options={models} {...props} />;
}

/** A checkbox with its label and an optional explanation beside it. */
export function CheckField({
  label,
  help,
  className,
  ...props
}: React.ComponentProps<typeof Checkbox> & {
  label: ReactNode;
  help?: ReactNode;
}) {
  const id = useId();
  return (
    <div className={cn("flex items-start gap-2.5", className)}>
      <Checkbox
        id={id}
        className="mt-0.5"
        aria-describedby={help ? `${id}-help` : undefined}
        {...props}
      />
      <div className="min-w-0 text-sm">
        <label htmlFor={id} className="cursor-pointer font-medium">
          {label}
        </label>
        {help && (
          <p id={`${id}-help`} className="text-xs text-muted-foreground">
            {help}
          </p>
        )}
      </div>
    </div>
  );
}

export function ColorInput(props: React.ComponentProps<typeof Input>) {
  return <Input type="color" className="w-full p-1" {...props} />;
}

/** The search box used above every list. */
export function SearchInput({
  label,
  className,
  ...props
}: React.ComponentProps<typeof Input> & { label: string }) {
  return (
    <InputGroup className={cn("w-full sm:w-72", className)}>
      <InputGroupAddon>
        <Search aria-hidden="true" />
      </InputGroupAddon>
      <InputGroupInput aria-label={label} placeholder={label} {...props} />
    </InputGroup>
  );
}

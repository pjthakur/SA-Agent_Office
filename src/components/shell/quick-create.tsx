"use client";

import { useId, useRef, useState } from "react";
import { ChevronDown, Server, ServerOff } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { Button } from "@/components/ui/button";
import type { WorkspaceForm } from "@/lib/workspace-search";
import { StatusBadge } from "@/components/common/status";
import { quickCreateActions } from "./quick-create-actions";

export default function QuickCreate({
  onCreate,
  workerOnline,
}: {
  onCreate: (kind: WorkspaceForm) => void;
  workerOnline: boolean;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const pending = useRef<WorkspaceForm | null>(null);
  const WorkerIcon = workerOnline ? Server : ServerOff;

  return (
    <DropdownMenu.Root open={open} onOpenChange={setOpen}>
      <DropdownMenu.Trigger asChild>
        <Button
          ref={trigger}
          aria-label="Quick create"
          title="Quick create"
          className="relative size-10 rounded-l-none rounded-r-full border-0 p-0 shadow-none before:absolute before:inset-y-2.5 before:left-0 before:w-px before:bg-primary-foreground/30 focus-visible:z-10 max-lg:size-11 touch:size-11 data-open:from-primary data-open:[&>svg]:rotate-180"
        >
          <ChevronDown className="transition-transform duration-150" />
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          collisionPadding={8}
          aria-label="Quick create actions"
          aria-labelledby={undefined}
          className="z-50 max-h-[var(--radix-dropdown-menu-content-available-height)] w-80 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-xl border bg-popover p-1.5 text-popover-foreground shadow-lg duration-100 outline-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0"
          onCloseAutoFocus={(event) => {
            const form = pending.current;
            if (!form) return;
            event.preventDefault();
            pending.current = null;
            // Let the menu's focus scope finish before the form takes focus.
            requestAnimationFrame(() => {
              trigger.current?.focus();
              onCreate(form);
            });
          }}
        >
          <DropdownMenu.Label className="px-2.5 py-2 text-xs font-medium text-muted-foreground">
            Create new
          </DropdownMenu.Label>
          <DropdownMenu.Group>
            {quickCreateActions.map((item) => (
              <DropdownMenu.Item
                key={item.form}
                aria-label={item.label}
                aria-describedby={`${id}-${item.form}`}
                textValue={item.label}
                className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 text-sm outline-none select-none data-highlighted:bg-selected data-highlighted:text-foreground"
                onSelect={() => {
                  pending.current = item.form;
                }}
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-link">
                  <item.icon className="size-4" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block font-medium">{item.label}</span>
                  <span
                    id={`${id}-${item.form}`}
                    className="mt-0.5 block text-xs leading-4 text-muted-foreground"
                  >
                    {item.description}
                  </span>
                </span>
              </DropdownMenu.Item>
            ))}
          </DropdownMenu.Group>
          <DropdownMenu.Separator className="mx-1 my-1.5 h-px bg-border" />
          <div className="flex items-center justify-between gap-2 px-2.5 py-2 text-xs text-muted-foreground">
            <span>Local headquarters</span>
            <StatusBadge tone={workerOnline ? "good" : "neutral"}>
              <WorkerIcon aria-hidden="true" />
              {workerOnline ? "Worker online" : "Worker offline"}
            </StatusBadge>
          </div>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

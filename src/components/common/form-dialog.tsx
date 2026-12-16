"use client";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/cn";

/** The one dialog frame: fixed title, scrolling body, full height on phones. */
export function FormDialog({
  open,
  onOpenChange,
  title,
  description,
  badges,
  wide = false,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  badges?: ReactNode;
  wide?: boolean;
  children: ReactNode;
}) {
  // Forms can open from several places, without a single Radix DialogTrigger.
  const opener = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    // Capture before the portal mounts. A field with autoFocus can otherwise
    // receive focus before Radix fires onOpenAutoFocus.
    if (!open) return;
    const active = document.activeElement;
    if (active instanceof HTMLElement && active !== document.body) {
      opener.current = active;
    }
  }, [open]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        onCloseAutoFocus={(event) => {
          if (!opener.current?.isConnected) return;
          event.preventDefault();
          opener.current.focus({ preventScroll: true });
        }}
        // Answering a confirmation must not close the dialog that asked it.
        onInteractOutside={(event) => {
          if (
            (event.target as Element | null)?.closest(
              '[role="alertdialog"], [data-slot="alert-dialog-overlay"]',
            )
          )
            event.preventDefault();
        }}
        className={cn(
          "flex max-h-[min(54rem,calc(100dvh-2rem))] flex-col gap-0 overflow-clip p-0 max-sm:top-auto max-sm:bottom-0 max-sm:max-h-[94dvh] max-sm:max-w-full max-sm:translate-y-0 max-sm:rounded-b-none",
          wide ? "sm:max-w-3xl" : "sm:max-w-lg",
        )}
      >
        <DialogHeader className="shrink-0 gap-1 border-b py-3.5 pr-14 pl-5">
          <DialogTitle className="text-base leading-6 font-semibold wrap-anywhere">
            {title}
          </DialogTitle>
          {badges && <div className="flex flex-wrap gap-1.5">{badges}</div>}
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogClose asChild>
          <Button
            variant="ghost"
            size="icon"
            className="absolute top-3 right-3 touch:top-1.5 touch:right-1.5"
            aria-label="Close dialog"
          >
            <X />
          </Button>
        </DialogClose>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-5">
          {children}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Stays in view while a long form scrolls. */
export function FormActions({
  error,
  note,
  children,
}: {
  error?: string;
  note?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="sticky bottom-0 z-10 -mx-5 mt-6 border-t bg-popover px-5 py-3 max-sm:pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      {error && (
        <p role="alert" className="mb-2 text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {note && (
          <div className="mr-auto text-xs text-muted-foreground max-sm:w-full">
            {note}
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

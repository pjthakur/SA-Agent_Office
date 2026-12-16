import type { ReactNode } from "react";
import { FolderOpen, type LucideIcon } from "lucide-react";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { cn } from "@/lib/cn";
import { searchPages } from "../shell/navigation";

export function PageHeader({
  title,
  description,
  badges,
  children,
  className,
}: {
  title: string;
  description?: ReactNode;
  badges?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  const Icon = searchPages.find((page) => page.label === title)?.icon;
  return (
    <header
      className={cn(
        "mb-4 flex shrink-0 flex-wrap items-start justify-between gap-x-6 gap-y-3",
        className,
      )}
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          {Icon && (
            <span
              aria-hidden="true"
              className="hidden size-8 shrink-0 place-items-center rounded-lg bg-linear-to-br from-depth to-depth/85 text-white shadow-xs ring-1 ring-inset ring-white/10 sm:grid dark:from-secondary dark:to-card dark:text-link"
            >
              <Icon className="size-[18px]" strokeWidth={1.8} />
            </span>
          )}
          <h1 className="text-[1.5rem] leading-8 font-[660] tracking-[-0.045em] wrap-anywhere sm:text-[1.75rem]">
            {title}
          </h1>
          {badges}
        </div>
        {description && (
          <p className="mt-1 max-w-[75ch] text-sm text-pretty text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {children && (
        <div className="flex flex-wrap items-center gap-2">{children}</div>
      )}
    </header>
  );
}

/** A titled block of one page. One border, no cards inside cards. */
export function Panel({
  title,
  description,
  count,
  actions,
  children,
  className,
  bodyClassName,
  headingLevel: Heading = "h2",
  ...props
}: Omit<React.ComponentProps<"section">, "title"> & {
  title?: ReactNode;
  description?: ReactNode;
  count?: number;
  actions?: ReactNode;
  bodyClassName?: string;
  headingLevel?: "h2" | "h3";
}) {
  return (
    <section
      data-slot="panel"
      aria-label={typeof title === "string" ? title : undefined}
      className={cn(
        "flex min-w-0 flex-col overflow-hidden rounded-2xl border glass-panel",
        className,
      )}
      {...props}
    >
      {title && (
        <div className="flex min-h-12 shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b bg-linear-to-r from-muted/40 to-transparent px-4 py-2">
          <div className="min-w-0">
            <Heading className="flex items-center gap-2 text-[0.9625rem] font-[630] tracking-[-0.025em]">
              {title}
              {count !== undefined && (
                <span className="rounded-md border bg-card px-1.5 py-px text-xs font-medium text-muted-foreground tabular-nums">
                  {count}
                </span>
              )}
            </Heading>
            {description && (
              <p className="text-xs text-muted-foreground">{description}</p>
            )}
          </div>
          {actions && (
            <div className="flex flex-wrap items-center gap-2">{actions}</div>
          )}
        </div>
      )}
      <div className={cn("min-h-0 flex-1", bodyClassName)}>{children}</div>
    </section>
  );
}

export function EmptyState({
  icon: Icon = FolderOpen,
  title,
  description,
  children,
  className,
}: {
  icon?: LucideIcon;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <Empty className={cn("py-10", className)}>
      <EmptyHeader>
        <EmptyMedia
          variant="icon"
          className="size-11 rounded-xl border bg-linear-to-br from-secondary to-card text-sky shadow-panel [&>svg]:size-5"
        >
          <Icon aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle role="heading" aria-level={3}>
          {title}
        </EmptyTitle>
        {description && <EmptyDescription>{description}</EmptyDescription>}
      </EmptyHeader>
      {children && <EmptyContent>{children}</EmptyContent>}
    </Empty>
  );
}

/**
 * A list that scrolls on its own. It takes keyboard focus so arrow and page
 * keys work, and hands the wheel back to the page at either end.
 */
export function ScrollRegion({
  label,
  className,
  ...props
}: React.ComponentProps<"div"> & { label: string }) {
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className={cn(
        "relative min-h-0 overflow-y-auto focus-visible:-outline-offset-2",
        className,
      )}
      {...props}
    />
  );
}

/** Label and value pairs, read across on wide screens. */
export function Facts({
  items,
  className,
  ...props
}: React.ComponentProps<"dl"> & {
  items: { label: string; value: ReactNode }[];
}) {
  return (
    <dl
      {...props}
      className={cn(
        "grid grid-cols-[minmax(6rem,max-content)_minmax(0,1fr)] gap-x-5 gap-y-2 text-sm",
        className,
      )}
    >
      {items.map((item) => (
        <div key={item.label} className="contents">
          <dt className="text-muted-foreground">{item.label}</dt>
          <dd className="min-w-0 wrap-anywhere">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function DocumentText({
  className,
  ...props
}: React.ComponentProps<"pre">) {
  return (
    <pre
      tabIndex={0}
      className={cn(
        "document-preview max-h-80 overflow-y-auto rounded-lg border bg-muted/60 p-3 font-mono text-xs leading-relaxed",
        className,
      )}
      {...props}
    />
  );
}

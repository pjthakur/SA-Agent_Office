import type { ReactNode } from "react";
import Link from "next/link";
import { cn } from "@/lib/cn";

/**
 * A row that opens a record. The whole row is the target; anything in `actions`
 * sits above the link and stays separately clickable.
 */
export function RecordRow({
  href,
  title,
  detail,
  status,
  media,
  actions,
  className,
  onNavigate,
  ...props
}: Omit<React.ComponentProps<"li">, "title"> & {
  href: string;
  title: ReactNode;
  detail?: ReactNode;
  status?: ReactNode;
  /** A small picture before the title. */
  media?: ReactNode;
  actions?: ReactNode;
  onNavigate?: () => void;
}) {
  return (
    <li
      className={cn(
        "relative flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-accent/60 focus-within:bg-selected/60 touch:min-h-12",
        className,
      )}
      {...props}
    >
      {media}
      <div className="min-w-0 flex-1">
        <Link
          href={href}
          onNavigate={onNavigate}
          className="line-clamp-2 font-medium wrap-anywhere after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring"
        >
          {title}
        </Link>
        {detail && (
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {detail}
          </p>
        )}
      </div>
      {status}
      {actions && (
        <div className="relative flex shrink-0 items-center gap-1">
          {actions}
        </div>
      )}
    </li>
  );
}

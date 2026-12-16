import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

/** Two or three views of the same list, one of them showing. */
export function Segmented<Value extends string>({
  label,
  value,
  onChange,
  options,
  className,
}: {
  label: string;
  value: Value;
  onChange: (value: Value) => void;
  options: readonly { value: Value; label: string; count?: number }[];
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn("flex w-fit gap-0.5 rounded-lg bg-muted p-0.5", className)}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Button
            key={option.value}
            type="button"
            size="sm"
            variant="ghost"
            aria-pressed={active}
            className={cn(
              "text-muted-foreground",
              active &&
                "bg-background text-foreground shadow-sm hover:bg-background dark:bg-accent",
            )}
            onClick={() => onChange(option.value)}
          >
            {option.label}
            {option.count !== undefined && (
              <span className="font-normal tabular-nums">{option.count}</span>
            )}
          </Button>
        );
      })}
    </div>
  );
}

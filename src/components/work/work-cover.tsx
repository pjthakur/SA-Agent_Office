import { Check } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * Flat shapes in the style of the office's wall art. A run's id picks them, so
 * a cover never changes and two runs of one workflow never look alike.
 */
const shapes = [
  "M0 0H30A30 30 0 0 1 0 30Z",
  "M30 0V30A30 30 0 0 1 0 0Z",
  "M30 30H0A30 30 0 0 1 30 0Z",
  "M0 30V0A30 30 0 0 1 30 30Z",
  "M0 30V15A15 15 0 0 1 30 15V30Z",
  "M0 0H30V15A15 15 0 0 1 0 15Z",
  "M0 0H15A15 15 0 0 1 15 30H0Z",
  "M30 0H15A15 15 0 0 0 15 30H30Z",
  "M15 4A11 11 0 1 1 15 26A11 11 0 1 1 15 4Z",
  "M0 0H30L0 30Z",
  "M30 0V30H0Z",
  "M0 0H30V6H0ZM0 12H30V18H0ZM0 24H30V30H0Z",
  "M0 0H6V30H0ZM12 0H18V30H12ZM24 0H30V30H24Z",
  "M15 0L30 15L15 30L0 15Z",
];
const grounds = [
  { ground: "fill-chart-1", inks: ["fill-card", "fill-chart-4"] },
  { ground: "fill-chart-4", inks: ["fill-card", "fill-chart-3"] },
  { ground: "fill-chart-3", inks: ["fill-card", "fill-chart-1"] },
  { ground: "fill-chart-5", inks: ["fill-card", "fill-chart-4"] },
  { ground: "fill-chart-2", inks: ["fill-card", "fill-chart-5"] },
];

function hash(value: string): number {
  let result = 2166136261;
  for (let i = 0; i < value.length; i++)
    result = Math.imul(result ^ value.charCodeAt(i), 16777619);
  return result >>> 0;
}

export function WorkCover({
  id,
  number,
  finished = false,
  className,
}: {
  id: string;
  /** Neighbouring numbers never share a ground colour. */
  number: number;
  finished?: boolean;
  className?: string;
}) {
  const seed = hash(id);
  const { ground, inks } = grounds[number % grounds.length];
  return (
    <span
      aria-hidden="true"
      data-slot="work-cover"
      className={cn("relative block aspect-square size-11 shrink-0", className)}
    >
      <svg
        viewBox="0 0 60 60"
        className="size-full overflow-hidden rounded-[18%]"
      >
        <rect width="60" height="60" className={ground} />
        {[0, 1, 2, 3].map((cell) => (
          <path
            key={cell}
            d={shapes[(seed >>> (cell * 7)) % shapes.length]}
            transform={`translate(${(cell % 2) * 30} ${cell > 1 ? 30 : 0})`}
            className={inks[((seed >>> (cell * 3 + 2)) + cell) % 2]}
          />
        ))}
      </svg>
      {finished && (
        <span className="absolute -right-1 -bottom-1 grid size-4.5 place-items-center rounded-full bg-success text-card ring-2 ring-card">
          <Check className="size-3" strokeWidth={3} />
        </span>
      )}
    </span>
  );
}

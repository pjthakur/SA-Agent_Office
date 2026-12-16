import {
  Blocks,
  Building2,
  ChartNoAxesCombined,
  CodeXml,
  Database,
  Landmark,
  Microscope,
  Scale,
  ShieldCheck,
} from "lucide-react";
import type { Department, Employee } from "@/lib/contracts";
import { cn } from "@/lib/cn";
import { Avatar } from "../avatar";

const symbols = new Map([
  ["executive", Landmark],
  ["operations", Blocks],
  ["engineering", CodeXml],
  ["research", Microscope],
  ["quality", ShieldCheck],
  ["data", Database],
  ["growth", ChartNoAxesCombined],
  ["finance", Scale],
]);

/** Keep each team's chosen colour in the illustration, away from text. */
function swatch(team?: Department) {
  return team && /^#[a-f\d]{6}$/i.test(team.color)
    ? team.color
    : "currentColor";
}

export function DepartmentMark({ team }: { team?: Department }) {
  const Icon = symbols.get(team?.id ?? "") ?? Building2;
  return (
    <span
      aria-hidden="true"
      className="relative isolate inline-grid size-6 shrink-0 place-items-center text-foreground"
    >
      <svg className="absolute inset-0 -z-10 size-full" viewBox="0 0 24 24">
        <rect width="24" height="24" rx="7" fill={swatch(team)} opacity=".23" />
      </svg>
      <Icon className="size-3.5" />
    </span>
  );
}

/** The portrait uses the same stored appearance as the office and editor. */
export function TeamPortrait({
  employee,
  team,
  className,
}: {
  employee: Employee;
  team?: Department;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative isolate block size-18 shrink-0 overflow-hidden rounded-[26%] bg-muted text-chart-2",
        className,
      )}
    >
      <svg
        viewBox="0 0 88 88"
        className="absolute inset-0 -z-10 size-full"
        fill={swatch(team)}
      >
        <rect width="88" height="88" opacity=".22" />
        <circle cx="44" cy="67" r="47" opacity=".32" />
        <circle cx="44" cy="67" r="39" opacity=".55" />
      </svg>
      <Avatar
        employee={employee}
        size={88}
        className="size-full rounded-none [&>rect]:hidden"
      />
    </span>
  );
}

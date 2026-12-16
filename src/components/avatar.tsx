"use client";

import type { Appearance, Employee } from "@/lib/contracts";
import { cn } from "@/lib/cn";

export function Avatar({
  employee,
  appearance,
  size = 44,
  className = "",
}: {
  employee?: Pick<Employee, "appearance" | "name" | "kind">;
  appearance?: Appearance;
  size?: number;
  className?: string;
}) {
  const look = appearance ??
    employee?.appearance ?? {
      skin: "#d8a07b",
      hair: "#293b35",
      shirt: "#48705a",
      glasses: false,
      style: 0,
    };
  const longHair = look.style % 3 === 1;
  return (
    <svg
      className={cn("shrink-0 rounded-[28%]", className)}
      width={size}
      height={size}
      viewBox="0 0 80 80"
      role="img"
      aria-label={employee ? `${employee.name} portrait` : "Employee portrait"}
    >
      <rect width="80" height="80" rx="22" fill={look.shirt} opacity=".13" />
      <path d="M12 82c0-21 10-29 28-29s28 8 28 29" fill={look.shirt} />
      <path d="m32 54 8 12 8-12" fill="#f7f4ea" />
      <path d="M35 47h10v12c-3 5-7 5-10 0" fill={look.skin} />
      {longHair && <path d="M22 35c0-21 36-21 36 0v28H22" fill={look.hair} />}
      <ellipse cx="40" cy="34" rx="18" ry="22" fill={look.hair} />
      <ellipse cx="24" cy="39" rx="4" ry="6" fill={look.skin} />
      <ellipse cx="56" cy="39" rx="4" ry="6" fill={look.skin} />
      <path
        d="M25 29c9 1 18-3 24-8 3 4 5 8 6 14v8c0 12-7 18-15 18s-15-7-15-18Z"
        fill={look.skin}
      />
      <path
        d="M27 34h7M46 34h7"
        stroke={look.hair}
        strokeWidth="1.8"
        strokeLinecap="round"
        opacity=".75"
      />
      <circle cx="32" cy="39" r="1.7" fill="#25352e" />
      <circle cx="49" cy="39" r="1.7" fill="#25352e" />
      <path
        d="m40 40-2 7h4"
        fill="none"
        stroke="#805940"
        strokeWidth="1"
        opacity=".5"
      />
      <path
        d="M35 51q5 4 10 0"
        fill="none"
        stroke="#774b3d"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      {look.glasses && (
        <g stroke="#263c35" fill="none" strokeWidth="1.6">
          <rect x="26" y="35" width="12" height="9" rx="3" />
          <rect x="43" y="35" width="12" height="9" rx="3" />
          <path d="M38 38h5M22 37h4M55 37h4" />
        </g>
      )}
      {employee?.kind === "dot" && (
        <g>
          <circle cx="66" cy="66" r="10" fill="#b8d8bd" />
          <path
            d="m62 66 3 3 5-6"
            fill="none"
            stroke="#214a39"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )}
    </svg>
  );
}

export default Avatar;

import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// The theme adds no size names of its own, only two radii and one spacing step.
const merge = extendTailwindMerge({
  extend: { theme: { spacing: ["gutter"], shadow: ["float"] } },
});

/** Join class names; the later of two conflicting Tailwind utilities wins. */
export function cn(...inputs: ClassValue[]): string {
  return merge(clsx(inputs));
}

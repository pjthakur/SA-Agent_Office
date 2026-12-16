import type { CSSProperties } from "react";

/**
 * A light that travels round the desk of a colleague the worker confirms is
 * working. Adapted from the moving border idea in Aceternity UI. With reduced
 * motion the border stays and the light stops.
 */
export function ActiveDesk({ x, y }: { x: number; y: number }) {
  return (
    <span
      aria-hidden="true"
      data-slot="active-desk"
      style={{ "--desk-x": `${x}px`, "--desk-y": `${y}px` } as CSSProperties}
      className="pointer-events-none absolute top-[calc(var(--office-camera-y)+var(--desk-y)*var(--office-camera-scale))] left-[calc(var(--office-camera-x)+var(--desk-x)*var(--office-camera-scale))] h-[calc(150px*var(--office-camera-scale))] w-[calc(170px*var(--office-camera-scale))] -translate-1/2 rounded-2xl border border-(--office-presence)/40"
    >
      <span className="absolute -inset-px animate-trace rounded-[inherit] bg-[conic-gradient(from_var(--trace-angle),transparent_60%,var(--office-presence)_85%,transparent)] mask-[linear-gradient(#000_0_0)_content-box_exclude,linear-gradient(#000_0_0)] p-0.5 motion-reduce:hidden" />
    </span>
  );
}

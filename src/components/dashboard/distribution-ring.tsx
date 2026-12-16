"use client";

import { Pie, PieChart } from "recharts";

export default function DistributionRing({
  groups,
  activeHref,
  onHighlight,
}: {
  groups: { label: string; count: number; fill: string; href: string }[];
  activeHref?: string;
  onHighlight: (href?: string) => void;
}) {
  return (
    <PieChart width={144} height={144} accessibilityLayer={false}>
      <Pie
        data={groups.map((group) => ({
          ...group,
          fillOpacity: !activeHref || activeHref === group.href ? 1 : 0.34,
        }))}
        dataKey="count"
        nameKey="label"
        innerRadius={50}
        outerRadius={69}
        startAngle={90}
        endAngle={-270}
        paddingAngle={groups.length > 1 ? Math.min(3, 35 / groups.length) : 0}
        cornerRadius={groups.length > 1 ? 3 : 0}
        stroke="none"
        rootTabIndex={-1}
        isAnimationActive={false}
        onMouseEnter={(_, i) => onHighlight(groups[i]?.href)}
        onMouseLeave={() => onHighlight()}
      />
    </PieChart>
  );
}

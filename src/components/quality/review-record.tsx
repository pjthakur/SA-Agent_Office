import type { ReactNode } from "react";
import { CircleCheck, CirclePause, CircleX } from "lucide-react";
import type { Review } from "@/lib/contracts";
import { plural, when } from "@/lib/format";
import type { Tone } from "@/lib/run-archive";
import { Progress } from "@/components/ui/progress";
import { SimulatedBadge, StatusBadge } from "../common/status";

export const verdicts: Record<
  Review["verdict"],
  { label: string; tone: Tone }
> = {
  pass: { label: "Passed", tone: "info" },
  fail: { label: "Rejected", tone: "bad" },
  blocked: { label: "Blocked", tone: "warn" },
};

/** One reviewer's verdict, with its findings folded away until asked for. */
export function ReviewRecord({
  review,
  reviewer,
  file,
}: {
  review: Review;
  reviewer: string;
  file?: ReactNode;
}) {
  const verdict = verdicts[review.verdict];
  const Icon = {
    pass: CircleCheck,
    blocked: CirclePause,
    fail: CircleX,
  }[review.verdict];
  const critical = review.defects.filter(
    (defect) => defect.severity === "critical",
  ).length;
  return (
    <li
      data-slot="review"
      className="space-y-2 px-4 py-3.5 transition-colors hover:bg-muted/25"
    >
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
        <StatusBadge tone={verdict.tone}>
          <Icon aria-hidden="true" />
          {verdict.label}
        </StatusBadge>
        <span className="font-semibold wrap-anywhere">{reviewer}</span>
        <time
          dateTime={review.createdAt}
          className="text-xs text-muted-foreground tabular-nums"
        >
          {when(review.createdAt)}
        </time>
        {review.simulated && <SimulatedBadge />}
        <div className="ml-auto flex items-center gap-2 text-xs font-semibold tabular-nums">
          <Progress
            aria-hidden="true"
            className="h-1.5 w-14 bg-accent [&>div]:bg-chart-3"
            value={review.score}
          />
          <span>
            <span className="sr-only">Score </span>
            {review.score}
            <span className="font-normal text-muted-foreground">/100</span>
          </span>
        </div>
      </div>
      {file && <div>{file}</div>}
      <p className="max-w-[90ch] wrap-anywhere text-muted-foreground">
        {review.summary}
      </p>
      {review.defects.length > 0 && (
        <details>
          <summary
            className={
              critical > 0
                ? "w-fit font-medium text-destructive hover:underline touch:py-3"
                : "w-fit font-medium hover:underline touch:py-3"
            }
          >
            {plural(review.defects.length, "finding")}
            {critical > 0 && `, ${critical} critical`}
          </summary>
          <Findings defects={review.defects} />
        </details>
      )}
    </li>
  );
}

export function Findings({ defects }: { defects: Review["defects"] }) {
  return (
    <ul className="mt-2 divide-y rounded-lg border bg-muted/35">
      {defects.map((defect, index) => (
        <li key={index} className="space-y-1.5 px-3 py-2.5 wrap-anywhere">
          <p>
            <span
              className={
                defect.severity === "critical"
                  ? "inline-block font-medium text-destructive first-letter:uppercase"
                  : "inline-block font-medium first-letter:uppercase"
              }
            >
              {defect.severity}:
            </span>{" "}
            {defect.description}
          </p>
          <p className="text-muted-foreground">Evidence: {defect.evidence}</p>
          <p className="text-muted-foreground">
            Correction: {defect.correction}
          </p>
        </li>
      ))}
    </ul>
  );
}

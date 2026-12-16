"use client";
import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { FileCheck2, ShieldAlert } from "lucide-react";
import type { Review, Snapshot } from "@/lib/contracts";
import { artifactPreviewHref } from "@/lib/artifact-url";
import { recordedArtifactVersions } from "@/lib/artifact-versions";
import { plainTitle } from "@/lib/run-archive";
import { Button } from "@/components/ui/button";
import { FilterSelect, SearchInput } from "../common/form";
import { EmptyState, PageHeader, Panel, ScrollRegion } from "../common/layout";
import { StatStrip } from "../common/stats";
import ApprovalQueue from "./approval-queue";
import { ReviewRecord, verdicts } from "./review-record";

const pageSize = 25;
const outcomes = [
  { key: "pass", mark: "bg-success" },
  { key: "fail", mark: "bg-destructive" },
  { key: "blocked", mark: "bg-warning" },
] as const;

/** The whole filtered set, including any earlier versions, even before paging. */
function ReviewBreakdown({ reviews }: { reviews: Review[] }) {
  const counts = { pass: 0, fail: 0, blocked: 0 };
  let simulations = 0;
  for (const review of reviews) {
    counts[review.verdict]++;
    if (review.simulated) simulations++;
  }
  return (
    <div className="space-y-2 border-b bg-muted/20 px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {outcomes.map(({ key, mark }) => (
          <span key={key} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={`size-2 rounded-sm ${mark}`} />
            {verdicts[key].label}
            <strong className="font-semibold text-foreground tabular-nums">
              {counts[key]}
            </strong>
          </span>
        ))}
        {simulations > 0 && (
          <span className="ml-auto tabular-nums">
            {simulations} of {reviews.length} simulated
          </span>
        )}
      </div>
      <div
        aria-hidden="true"
        className="flex h-1.5 gap-0.5 overflow-hidden rounded-full"
      >
        {outcomes.map(({ key, mark }) =>
          counts[key] > 0 ? (
            <span
              key={key}
              style={{ flexGrow: counts[key] }}
              className={mark}
            />
          ) : null,
        )}
      </div>
    </div>
  );
}

export default function QualityCenter({ data }: { data: Snapshot }) {
  const [verdict, setVerdict] = useState("");
  const [query, setQuery] = useState("");
  const [criticalOnly, setCriticalOnly] = useState(false);
  const [shown, setShown] = useState(pageSize);
  const results = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  function startAtFirstReview() {
    setShown(pageSize);
    if (results.current) results.current.scrollTop = 0;
  }
  const versionsByFile = useMemo(
    () =>
      new Map(
        data.artifacts.map((file) => [
          file.id,
          recordedArtifactVersions(file, data.events, data.reviews),
        ]),
      ),
    [data.artifacts, data.events, data.reviews],
  );
  const names = useMemo(
    () => new Map(data.employees.map((person) => [person.id, person.name])),
    [data.employees],
  );
  const titles = useMemo(
    () => new Map(data.artifacts.map((file) => [file.id, file.title])),
    [data.artifacts],
  );
  const critical = useMemo(() => {
    let count = 0;
    const ids = new Set<string>();
    for (const review of data.reviews) {
      for (const defect of review.defects) {
        if (defect.severity !== "critical") continue;
        count++;
        ids.add(review.id);
      }
    }
    return { count, ids };
  }, [data.reviews]);
  const term = query.trim().toLowerCase();
  const reviews = useMemo(() => {
    return data.reviews
      .filter((review) => {
        if (verdict && review.verdict !== verdict) return false;
        if (criticalOnly && !critical.ids.has(review.id)) return false;
        if (!term) return true;
        return (
          [
            names.get(review.reviewerId),
            titles.get(review.artifactId),
            review.artifactId,
            review.artifactHash,
            review.summary,
          ].some((value) => value?.toLowerCase().includes(term)) ||
          review.defects.some((defect) =>
            defect.description.toLowerCase().includes(term),
          )
        );
      })
      .reverse();
  }, [data.reviews, names, titles, term, verdict, criticalOnly, critical]);
  const filtered = term || verdict || criticalOnly;
  return (
    <>
      <PageHeader
        title="Quality center"
        description="Independent reviews and approvals tied to exact deliverable versions."
      >
        <StatStrip
          items={[
            { label: "Independent reviews", value: data.reviews.length },
            {
              label: "Pending approvals",
              value: data.approvals.filter((a) => a.status === "pending")
                .length,
            },
            {
              label: "Critical defects",
              value: critical.count,
            },
          ]}
        />
      </PageHeader>
      <div className="grid gap-4 lg:grid-cols-[minmax(22rem,2fr)_minmax(0,3fr)] fit:min-h-0 fit:flex-1 fit:grid-rows-1">
        <ApprovalQueue
          data={data}
          versionsByFile={versionsByFile}
          className="scroll-mt-20 max-lg:max-h-[80dvh] fit:min-h-0"
        />
        <Panel
          data-slot="review-evidence"
          title="Review evidence"
          count={reviews.length}
          className="fit:min-h-0"
          bodyClassName="flex min-h-0 flex-col max-lg:max-h-[80dvh]"
          actions={
            <FilterSelect
              label="Filter reviews by verdict"
              value={verdict}
              onChange={(event) => {
                setVerdict(event.target.value);
                startAtFirstReview();
              }}
              options={[
                { value: "", label: "All verdicts" },
                { value: "pass", label: "Passed" },
                { value: "fail", label: "Rejected" },
                { value: "blocked", label: "Blocked" },
              ]}
            />
          }
        >
          {data.reviews.length > 0 && (
            <div className="flex shrink-0 flex-wrap items-center gap-2 border-b px-4 py-2.5">
              <SearchInput
                ref={search}
                label="Search review evidence"
                placeholder="Reviewer, file or finding"
                className="min-w-0 flex-1 basis-44 sm:w-auto"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  startAtFirstReview();
                }}
              />
              {(critical.count > 0 || criticalOnly) && (
                <Button
                  variant={criticalOnly ? "destructive" : "outline"}
                  aria-pressed={criticalOnly}
                  onClick={() => {
                    setCriticalOnly(!criticalOnly);
                    startAtFirstReview();
                  }}
                >
                  <ShieldAlert
                    className="text-destructive"
                    aria-hidden="true"
                  />
                  Critical only
                </Button>
              )}
            </div>
          )}
          <ScrollRegion ref={results} label="Review results">
            {reviews.length ? (
              <>
                <ReviewBreakdown reviews={reviews} />
                <ul className="divide-y">
                  {reviews.slice(0, shown).map((review) => {
                    const title = titles.get(review.artifactId);
                    const reference = `${title ? plainTitle(title) : review.artifactId}, version ${review.artifactVersion} (${review.artifactHash.slice(0, 12)})`;
                    const recorded = versionsByFile
                      .get(review.artifactId)
                      ?.some(
                        (item) =>
                          item.version === review.artifactVersion &&
                          item.hash === review.artifactHash,
                      );
                    return (
                      <ReviewRecord
                        key={review.id}
                        review={review}
                        reviewer={
                          names.get(review.reviewerId) ?? review.reviewerId
                        }
                        file={
                          recorded ? (
                            <Link
                              className="wrap-anywhere text-link hover:underline"
                              href={artifactPreviewHref({
                                id: review.artifactId,
                                version: review.artifactVersion,
                                hash: review.artifactHash,
                              })}
                            >
                              {reference}
                            </Link>
                          ) : (
                            <span className="wrap-anywhere">{reference}</span>
                          )
                        }
                      />
                    );
                  })}
                </ul>
                {reviews.length > shown && (
                  <div className="border-t p-3 text-center">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setShown((count) => count + pageSize)}
                    >
                      Show {Math.min(pageSize, reviews.length - shown)} more
                    </Button>
                  </div>
                )}
              </>
            ) : (
              <EmptyState
                icon={FileCheck2}
                title={filtered ? "No matching reviews" : "No reviews yet"}
                className="bg-linear-to-b from-chart-2/5 to-transparent **:data-[slot=empty-icon]:bg-chart-2/15 **:data-[slot=empty-icon]:text-link"
                description={
                  filtered
                    ? "Try another reviewer, file, finding or verdict."
                    : "Each review records its reviewer, verdict, defects and the exact version inspected."
                }
              >
                {filtered ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      search.current?.focus();
                      setQuery("");
                      setVerdict("");
                      setCriticalOnly(false);
                      startAtFirstReview();
                    }}
                  >
                    Clear review filters
                  </Button>
                ) : (
                  <Button variant="outline" asChild>
                    <Link href="/workflows">Browse workflows</Link>
                  </Button>
                )}
              </EmptyState>
            )}
          </ScrollRegion>
        </Panel>
      </div>
    </>
  );
}

"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FileSearch, History, MessagesSquare } from "lucide-react";
import type { Snapshot, SnapshotArtifact } from "@/lib/contracts";
import { artifactPreviewHref, savedRevisionUrl } from "@/lib/artifact-url";
import { recordedArtifactVersions } from "@/lib/artifact-versions";
import { recordHref } from "@/lib/workspace-search";
import { archiveHref, plainTitle, workTitle } from "@/lib/run-archive";
import { useRecords } from "@/lib/use-records";
import { plural } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Crumbs } from "../common/crumbs";
import { FormField, SelectField } from "../common/form";
import { Facts, PageHeader, Panel } from "../common/layout";
import { RecordStatus, SimulatedBadge, StatusBadge } from "../common/status";
import { ReviewRecord } from "../quality/review-record";
import ArtifactPreview from "./artifact-preview";

export default function DeliverableDetail({
  data,
  artifact,
}: {
  data: Snapshot;
  artifact: SnapshotArtifact;
}) {
  const params = useSearchParams();
  const index = useRecords(data);
  const router = useRouter();
  const requestedVersion = params.get("version");
  const requestedHash = params.get("hash");
  const unpinned = requestedVersion === null && requestedHash === null;
  const versions = recordedArtifactVersions(
    artifact,
    data.events,
    data.reviews,
  );
  const selected = unpinned
    ? versions[0]
    : versions.find(
        (version) =>
          String(version.version) === requestedVersion &&
          version.hash === requestedHash,
      );
  const latestHref = artifactPreviewHref(artifact);
  useEffect(() => {
    // Keep the bytes under review fixed when an incoming workspace update replaces the file.
    if (unpinned) window.history.replaceState(null, "", latestHref);
  }, [unpinned, latestHref]);
  const isCurrent = selected?.version === artifact.version;
  const owner = data.employees.find(
    (employee) => employee.id === artifact.employeeId,
  );
  const task = data.tasks.find((item) => item.id === artifact.taskId);
  const run = data.runs.find(
    (item) => item.id === (artifact.runId ?? task?.runId),
  );
  const title = plainTitle(artifact.title);
  const project = data.projects.find((item) => item.id === artifact.projectId);
  const reviews = selected
    ? data.reviews
        .filter(
          (review) =>
            review.artifactId === artifact.id &&
            review.artifactVersion === selected.version &&
            review.artifactHash === selected.hash,
        )
        .slice()
        .reverse()
    : [];
  const missing = artifact.version - versions.length;

  return (
    <>
      <Crumbs
        items={[
          { label: "All deliverables", href: "/deliverables" },
          ...(run
            ? [{ label: workTitle(index, run), href: archiveHref(run.id) }]
            : []),
          { label: title },
        ]}
      />
      <PageHeader
        title={title}
        badges={
          <>
            {selected &&
              (isCurrent ? (
                <RecordStatus status={artifact.status} />
              ) : (
                <StatusBadge tone="warn">Earlier version</StatusBadge>
              ))}
            {artifact.simulated && (
              <SimulatedBadge>Simulated output</SimulatedBadge>
            )}
          </>
        }
      >
        {reviews.length > 0 && (
          <Button
            variant="outline"
            onClick={() => {
              const panel = document.getElementById("revision-reviews");
              panel?.focus({ preventScroll: true });
              panel?.scrollIntoView({ block: "start" });
            }}
          >
            <MessagesSquare aria-hidden="true" /> View{" "}
            {plural(reviews.length, "review")}
          </Button>
        )}
      </PageHeader>
      <div className="mb-4 lg:hidden">
        <FormField
          label="Version"
          help={
            missing > 0
              ? `${plural(missing, "earlier revision has", "earlier revisions have")} no recorded checksum.`
              : undefined
          }
        >
          <SelectField
            value={selected?.version ?? ""}
            onChange={(event) => {
              const revision = versions.find(
                (item) => String(item.version) === event.target.value,
              );
              if (revision)
                router.push(
                  artifactPreviewHref({ id: artifact.id, ...revision }),
                  { scroll: false },
                );
            }}
          >
            {!selected && (
              <option value="" disabled>
                Unavailable version
              </option>
            )}
            {versions.map((revision) => (
              <option key={revision.version} value={revision.version}>
                Version {revision.version}
                {revision.version === artifact.version ? " (current)" : ""}
              </option>
            ))}
          </SelectField>
        </FormField>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-4">
          <Panel
            title={
              <>
                <FileSearch aria-hidden="true" className="size-4 text-link" />
                File preview
              </>
            }
            aria-label="File preview"
            actions={
              selected && (
                <Badge variant="info">Version {selected.version}</Badge>
              )
            }
            bodyClassName="p-4"
          >
            {selected ? (
              <ArtifactPreview
                key={selected.hash + selected.version}
                previewClassName="max-h-[max(24rem,62dvh)]"
                artifact={{
                  ...artifact,
                  ...selected,
                  storageLocation: isCurrent
                    ? artifact.storageLocation
                    : undefined,
                }}
                url={savedRevisionUrl({ id: artifact.id, ...selected })}
              />
            ) : (
              <div role="status" className="space-y-3">
                <p>
                  This version and checksum do not match a recorded revision.
                </p>
                <Button asChild variant="outline">
                  <Link href={latestHref}>Open current version</Link>
                </Button>
              </div>
            )}
          </Panel>
          {selected && (
            <Panel
              id="revision-reviews"
              tabIndex={-1}
              className="scroll-mt-20"
              title={`Reviews for v${selected.version}`}
              count={reviews.length}
            >
              {reviews.length ? (
                <ul className="divide-y">
                  {reviews.map((review) => (
                    <ReviewRecord
                      key={review.id}
                      review={review}
                      reviewer={
                        data.employees.find(
                          (employee) => employee.id === review.reviewerId,
                        )?.name ?? review.reviewerId
                      }
                    />
                  ))}
                </ul>
              ) : (
                <p className="p-4 text-muted-foreground">
                  No reviews recorded for this version.
                </p>
              )}
            </Panel>
          )}
        </div>
        <aside className="min-w-0 space-y-4" aria-label="Deliverable details">
          <Panel
            title={
              <>
                <History aria-hidden="true" className="size-4 text-link" />
                Version history
              </>
            }
            aria-label="Version history"
            className="max-lg:hidden"
          >
            <ul className="max-h-[45dvh] overflow-y-auto">
              {versions.map((revision) => {
                const active = revision.version === selected?.version;
                return (
                  <li key={revision.version} className="group/entry">
                    <Link
                      href={artifactPreviewHref({
                        id: artifact.id,
                        ...revision,
                      })}
                      scroll={false}
                      aria-current={active ? "page" : undefined}
                      className="flex items-stretch gap-3 px-4 hover:bg-muted focus-visible:-outline-offset-2 aria-[current=page]:bg-selected"
                    >
                      <span
                        aria-hidden="true"
                        className="flex w-3 shrink-0 flex-col items-center"
                      >
                        <span className="w-px flex-1 bg-border group-first/entry:invisible" />
                        <span
                          className={
                            active
                              ? "size-2.5 rounded-full bg-link ring-4 ring-link/15"
                              : "size-2.5 rounded-full border-2 border-input"
                          }
                        />
                        <span className="w-px flex-1 bg-border group-last/entry:invisible" />
                      </span>
                      <span className="flex-1 py-3">
                        <span className="block font-medium">
                          Version {revision.version}
                        </span>
                        <code className="font-mono text-xs text-muted-foreground">
                          {revision.hash.slice(0, 12)}
                        </code>
                      </span>
                      {revision.version === artifact.version && (
                        <Badge variant="outline" className="self-center">
                          Current
                        </Badge>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
            {missing > 0 && (
              <p className="border-t px-4 py-2.5 text-xs text-muted-foreground">
                {plural(
                  missing,
                  "earlier revision has",
                  "earlier revisions have",
                )}{" "}
                no recorded checksum.
              </p>
            )}
          </Panel>
          <Panel title="Source records" bodyClassName="p-4">
            <Facts
              items={[
                {
                  label: "Creator",
                  value: owner ? (
                    <RecordLink href={recordHref("person", owner.id)}>
                      {owner.name}
                    </RecordLink>
                  ) : artifact.employeeId === "system" ? (
                    "System workflow"
                  ) : (
                    artifact.employeeId
                  ),
                },
                ...(task
                  ? [
                      {
                        label: "Assignment",
                        value: (
                          <RecordLink href={recordHref("task", task.id)}>
                            {plainTitle(task.title)}
                          </RecordLink>
                        ),
                      },
                    ]
                  : []),
                ...(run
                  ? [
                      {
                        label: "Run",
                        value: (
                          <RecordLink
                            href={archiveHref(run.id, {
                              task: artifact.taskId,
                            })}
                          >
                            {workTitle(index, run)}
                          </RecordLink>
                        ),
                      },
                    ]
                  : []),
                ...(project
                  ? [
                      {
                        label: "Project",
                        value: (
                          <RecordLink href={recordHref("project", project.id)}>
                            {plainTitle(project.name)}
                          </RecordLink>
                        ),
                      },
                    ]
                  : []),
              ]}
            />
          </Panel>
        </aside>
      </div>
    </>
  );
}

function RecordLink(props: React.ComponentProps<typeof Link>) {
  return <Link className="text-link hover:underline" {...props} />;
}

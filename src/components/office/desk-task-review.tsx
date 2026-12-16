"use client";

import { plainTitle } from "@/lib/run-archive";
import Link from "next/link";
import { useRef, useState } from "react";
import type { Approval, Employee } from "../../lib/contracts";
import { action, useCompany } from "../../lib/client";
import { recordHref } from "../../lib/workspace-search";
import ArtifactPreview from "../deliverables/artifact-preview";
import type { OfficeTaskSignals } from "./office-task-signals";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/cn";
import { plural } from "@/lib/format";
import { FormField } from "../common/form";
import { FormDialog } from "../common/form-dialog";
import { RecordStatus, SimulatedBadge } from "../common/status";

type DeskApproval = OfficeTaskSignals["approvals"][number];
type Feedback = { message: string; error: boolean };

/** Keep the revision the founder actually opened, including when another tab replaces the gate. */
function OutputReview({
  item,
  current,
  close,
}: {
  item: DeskApproval;
  current: boolean;
  close: (feedback?: Feedback) => void;
}) {
  const [note, setNote] = useState("");
  const [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const saving = useRef(false);
  const { output, task, approval } = item;

  async function decide(approved: boolean) {
    if (saving.current || !current || !verified) return;
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      const result: Approval = await action("approval.resolve", {
        id: approval.id,
        approved,
        reason: note.trim(),
      });
      if (result.status === "approved" || result.status === "rejected") {
        close({
          message:
            result.status === "approved"
              ? `Approved version ${output?.version} of ${plainTitle(task.title)}.`
              : `Changes requested for ${plainTitle(task.title)}.`,
          error: false,
        });
      } else {
        close({
          message:
            result.reason ||
            "The saved version changed. Review the current approval.",
          error: true,
        });
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "The decision could not be saved.",
      );
      void useCompany.getState().refresh({ force: true });
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return (
    <FormDialog
      open
      wide
      title="Review output"
      description={plainTitle(task.title)}
      onOpenChange={(open) => {
        if (!open && !saving.current) close();
      }}
    >
      <div className="space-y-4">
        {(task.simulated || output?.simulated) && <SimulatedBadge />}
        {output && (current || busy) ? (
          <>
            <h3 className="font-semibold wrap-anywhere">
              {plainTitle(output.title)}, version {output.version}
            </h3>
            <ArtifactPreview artifact={output} onVerifiedChange={setVerified} />
            <FormField label="Decision note (optional)">
              <Textarea
                rows={2}
                maxLength={5000}
                disabled={busy}
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            </FormField>
            <div
              className="flex flex-wrap justify-end gap-2"
              role="group"
              aria-label="Founder decision"
            >
              <Button
                variant="outline"
                disabled={!current || !verified || busy}
                onClick={() => void decide(false)}
              >
                Request changes
              </Button>
              <Button
                disabled={!current || !verified || busy}
                onClick={() => void decide(true)}
              >
                Approve
              </Button>
            </div>
          </>
        ) : (
          <p role="status">
            This version is no longer awaiting approval.{" "}
            <Link
              className="text-link hover:underline"
              href={
                "/approvals?view=history#approval-" +
                encodeURIComponent(approval.id)
              }
            >
              View approval history
            </Link>
          </p>
        )}
        {error && (
          <p className="text-destructive" role="alert">
            {error}
          </p>
        )}
      </div>
    </FormDialog>
  );
}

export function DeskTaskReview({
  employeeId,
  employees,
  deskSignals,
}: {
  employeeId: string;
  employees: readonly Employee[];
  deskSignals: ReadonlyMap<string, OfficeTaskSignals>;
}) {
  const signals = deskSignals.get(employeeId);
  const waiting = signals?.waiting ?? [];
  const approvals = signals?.approvals ?? [];
  const [review, setReview] = useState<DeskApproval>();
  const [feedback, setFeedback] = useState<Feedback>();
  const trigger = useRef<HTMLButtonElement | null>(null);
  const feedbackRef = useRef<HTMLParagraphElement>(null);

  function reviewButton(item: DeskApproval) {
    if (!item.output) {
      return (
        <span className="text-xs text-muted-foreground">
          Recorded output unavailable.{" "}
          <Link
            className="text-link hover:underline"
            href={"/approvals#approval-" + encodeURIComponent(item.approval.id)}
          >
            Open approval
          </Link>
        </span>
      );
    }
    return (
      <Button
        variant="outline"
        size="sm"
        onClick={(event) => {
          trigger.current = event.currentTarget;
          setFeedback(undefined);
          setReview(item);
        }}
      >
        Review output
      </Button>
    );
  }

  const liveReview =
    review &&
    deskSignals
      .get(review.task.employeeId)
      ?.approvals.find((item) => item.approval.id === review.approval.id);
  if (!signals && !review && !feedback) return null;

  const linkClass = "text-link wrap-anywhere hover:underline";
  const headingClass = "mb-1.5 text-xs font-medium text-muted-foreground";
  return (
    <div className="space-y-4">
      {approvals.length > 0 && (
        <section aria-label="Needs your approval">
          <h4 className={headingClass}>Needs your approval</h4>
          <ul className="divide-y rounded-lg border">
            {approvals.map((item) => (
              <li
                key={item.approval.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
              >
                <div className="min-w-0 flex-1 basis-40">
                  <Link
                    className={linkClass}
                    href={recordHref("task", item.task.id)}
                  >
                    {plainTitle(item.task.title)}
                  </Link>
                  <p className="text-xs text-muted-foreground">
                    {[
                      item.output ? `Version ${item.output.version}` : "",
                      item.task.simulated || item.output?.simulated
                        ? "Simulation"
                        : "",
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </p>
                </div>
                {reviewButton(item)}
              </li>
            ))}
          </ul>
        </section>
      )}
      {waiting.length > 0 && (
        <section aria-label="Waiting on tasks">
          <h4 className={headingClass}>Waiting on tasks</h4>
          <ul className="divide-y rounded-lg border">
            {waiting.map(({ task: assignment, prerequisites }) => (
              <li key={assignment.id} className="px-3 py-2">
                <Link
                  className={linkClass}
                  href={recordHref("task", assignment.id)}
                >
                  {plainTitle(assignment.title)}
                </Link>
                <p className="text-xs text-muted-foreground">
                  Waiting on {plural(prerequisites.length, "prerequisite")}
                  {assignment.simulated && ", simulation"}
                </p>
                <ul
                  className="mt-1.5 space-y-2 pl-4"
                  aria-label={`Prerequisites for ${assignment.title}`}
                >
                  {prerequisites.map(({ id, task }) => {
                    if (!task)
                      return <li key={id}>Unavailable assignment {id}</li>;
                    const owner = employees.find(
                      (employee) => employee.id === task.employeeId,
                    );
                    const pending = deskSignals
                      .get(task.employeeId)
                      ?.approvals.find((item) => item.task.id === id);
                    return (
                      <li key={id} className="space-y-1">
                        <Link
                          className={linkClass}
                          href={recordHref("task", task.id)}
                        >
                          {plainTitle(task.title)}
                        </Link>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <RecordStatus status={task.status} />
                          {owner && <span>{owner.name}</span>}
                          {task.simulated && <span>Simulation</span>}
                        </div>
                        {task.error && (
                          <p className="wrap-anywhere text-destructive">
                            {task.error}
                          </p>
                        )}
                        {pending && reviewButton(pending)}
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ul>
        </section>
      )}
      {feedback && (
        <p
          tabIndex={-1}
          ref={feedbackRef}
          role={feedback.error ? "alert" : "status"}
          className={cn(
            "rounded-lg px-3 py-2 focus:outline-none",
            feedback.error
              ? "bg-destructive-muted text-destructive"
              : "bg-success-muted text-success",
          )}
        >
          {feedback.message}
        </p>
      )}
      {review && (
        <OutputReview
          key={review.approval.id}
          item={review}
          current={Boolean(
            liveReview?.output &&
            liveReview.output.hash === review.output?.hash &&
            liveReview.output.version === review.output.version,
          )}
          close={(result) => {
            setReview(undefined);
            setFeedback(result);
            requestAnimationFrame(() => {
              if (result) feedbackRef.current?.focus({ preventScroll: true });
              else if (trigger.current?.isConnected)
                trigger.current.focus({ preventScroll: true });
              else
                document
                  .querySelector<HTMLElement>("[data-selected-colleague]")
                  ?.focus({ preventScroll: true });
            });
          }}
        />
      )}
    </div>
  );
}

"use client";
import { useState } from "react";
import Link from "next/link";
import { Copy } from "lucide-react";
import type { Snapshot } from "@/lib/contracts";
import { recordHref } from "@/lib/workspace-search";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar } from "../avatar";
import { DocumentText, Facts, PageHeader, Panel } from "../common/layout";

export default function CooPortal({
  data,
  notify,
}: {
  data: Snapshot;
  notify: (text: string) => void;
}) {
  const [brief, setBrief] = useState("");
  const coo = data.employees.find((employee) => employee.kind === "dot");
  async function copyBriefing() {
    try {
      const response = await fetch("/api/briefing");
      const text = JSON.stringify(await response.json(), null, 2);
      setBrief(text);
      await navigator.clipboard.writeText(text);
      notify("Executive briefing copied for Kuchu Puchu");
    } catch {
      notify("Could not copy. Use the briefing preview.");
    }
  }
  return (
    <>
      <div className="flex items-start gap-4">
        {coo && <Avatar employee={coo} size={56} className="max-sm:hidden" />}
        <PageHeader
          className="flex-1"
          title="Kuchu Puchu, your COO."
          description="Your existing ChatGPT Dot, the company’s permanent operating leader. The existing Dot is not directly connected to this application."
          badges={
            <Badge variant="outline">Permanent executive designation</Badge>
          }
        >
          {coo && (
            <Button asChild variant="outline">
              <Link href={recordHref("person", coo.id)}>View profile</Link>
            </Button>
          )}
          <Button onClick={() => void copyBriefing()}>
            <Copy /> Copy executive briefing
          </Button>
        </PageHeader>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(20rem,2fr)]">
        <Panel
          title="Manual handoff available"
          description="No public Dot API or authenticated connection has been verified."
          bodyClassName="p-4"
        >
          <p className="mb-2">
            Decisions travel through you, in your existing conversation:
          </p>
          <ul className="max-w-[70ch] list-disc space-y-1.5 pl-5 marker:text-muted-foreground">
            <li>Copy a fresh executive briefing.</li>
            <li>Discuss priorities with your existing Kuchu Puchu Dot.</li>
            <li>Apply approved decisions through this workspace.</li>
          </ul>
        </Panel>
        <Panel title="Founder decision queue" bodyClassName="p-4">
          <Facts
            items={[
              {
                label: "Pending approvals",
                value: data.approvals.filter((a) => a.status === "pending")
                  .length,
              },
              {
                label: "Blocked assignments",
                value: data.tasks.filter((t) =>
                  ["blocked", "quota_limited", "failed"].includes(t.status),
                ).length,
              },
              {
                label: "Active projects",
                value: data.projects.filter((p) => p.status === "active")
                  .length,
              },
              { label: "COO authority", value: "Founder controlled" },
            ]}
          />
          <Button asChild variant="outline" className="mt-4">
            <Link href="/reviews">Open approval center</Link>
          </Button>
        </Panel>
      </div>
      {brief && (
        <Panel title="Current briefing" className="mt-4" bodyClassName="p-4">
          <DocumentText>{brief}</DocumentText>
        </Panel>
      )}
    </>
  );
}

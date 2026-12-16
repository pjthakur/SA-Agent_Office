"use client";
import { useState } from "react";
import { BookOpen, Plus } from "lucide-react";
import type { Snapshot } from "@/lib/contracts";
import { dateLong } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SearchInput } from "../common/form";
import { EmptyState, PageHeader, Panel } from "../common/layout";
import { StatusBadge } from "../common/status";

export default function Knowledge({
  data,
  onCreate,
}: {
  data: Snapshot;
  onCreate: () => void;
}) {
  const [query, setQuery] = useState("");
  const entries = data.knowledge.filter((entry) =>
    `${entry.title} ${entry.content}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  return (
    <>
      <PageHeader
        title="Company knowledge"
        description="Approved entries are added to assignments they are relevant to."
      >
        <Button onClick={onCreate}>
          <Plus /> Add knowledge
        </Button>
      </PageHeader>
      <SearchInput
        label="Search company knowledge"
        className="mb-3"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <Panel>
        {entries.length ? (
          <ul className="divide-y 4xl:grid 4xl:grid-cols-2">
            {entries.map((entry) => (
              <li
                key={entry.id}
                className="grid gap-x-8 gap-y-2 px-4 py-4 lg:grid-cols-[minmax(14rem,1fr)_minmax(0,3fr)]"
              >
                <div>
                  <h2 className="text-sm font-semibold">{entry.title}</h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Added {dateLong(entry.createdAt)}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Badge className="capitalize">{entry.scope}</Badge>
                    {entry.approved && (
                      <StatusBadge tone="good">Approved</StatusBadge>
                    )}
                  </div>
                </div>
                <p
                  tabIndex={0}
                  role="region"
                  aria-label={`${entry.title} content`}
                  className="max-h-[max(20rem,50dvh)] max-w-[80ch] overflow-y-auto whitespace-pre-wrap wrap-anywhere"
                >
                  {entry.content}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={BookOpen}
            title={
              data.knowledge.length
                ? "No entries match this search"
                : "No knowledge entries yet"
            }
            description={
              data.knowledge.length
                ? "Try another word."
                : "Add guidance your employees should follow."
            }
          />
        )}
      </Panel>
    </>
  );
}

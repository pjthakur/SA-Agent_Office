"use client";

import { useEffect, useState } from "react";
import { ArrowDownToLine } from "lucide-react";
import type { SnapshotArtifact } from "@/lib/contracts";
import { artifactVersionUrl } from "@/lib/artifact-url";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { DocumentText } from "../common/layout";

export default function ArtifactPreview({
  artifact,
  url = artifactVersionUrl(artifact),
  onVerifiedChange,
  previewClassName,
}: {
  artifact: SnapshotArtifact;
  url?: string;
  onVerifiedChange?: (verified: boolean) => void;
  previewClassName?: string;
}) {
  const [body, setBody] = useState<string | null>(null);
  const [failure, setFailure] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setBody(null);
    setFailure("");
    onVerifiedChange?.(false);
    async function load() {
      try {
        const response = await fetch(url, {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok) {
          if (response.status === 409)
            throw new Error(
              "A newer version is available. Reopen the deliverable to view it.",
            );
          throw new Error("The verified file could not be loaded.");
        }
        const text = await response.text();
        if (!controller.signal.aborted) {
          setBody(text);
          onVerifiedChange?.(true);
        }
      } catch (error) {
        if (!controller.signal.aborted)
          setFailure(
            error instanceof Error
              ? error.message
              : "The file could not be loaded.",
          );
      }
    }
    void load();
    return () => controller.abort();
  }, [url, retry, onVerifiedChange]);

  return (
    <div className="space-y-3">
      {artifact.storageLocation && (
        <p className="text-xs text-muted-foreground">
          Location in your data folder{" "}
          <code className="font-mono wrap-anywhere text-foreground">
            {artifact.storageLocation}
          </code>
        </p>
      )}
      {failure ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-destructive-muted px-3 py-2.5 text-destructive"
        >
          {failure}
          <Button
            variant="outline"
            size="sm"
            className="text-foreground"
            onClick={() => setRetry((n) => n + 1)}
          >
            Retry preview
          </Button>
        </div>
      ) : body === null ? (
        <p
          role="status"
          className="flex items-center gap-2 text-muted-foreground"
        >
          <Spinner /> Loading file
        </p>
      ) : (
        <DocumentText className={previewClassName}>{body}</DocumentText>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <code className="min-w-0 flex-1 basis-60 font-mono text-xs wrap-anywhere text-muted-foreground">
          SHA-256 {artifact.hash}
        </code>
        <Button asChild variant="outline" size="sm">
          <a href={url}>
            <ArrowDownToLine /> Download v{artifact.version}
          </a>
        </Button>
      </div>
    </div>
  );
}

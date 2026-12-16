import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import Deliverables from "../src/components/deliverables/deliverables";
import ArtifactPreview from "../src/components/deliverables/artifact-preview";
import { artifactVersionUrl } from "../src/lib/artifact-url";
import type { Snapshot, SnapshotArtifact } from "../src/lib/contracts";
import { makeSeed } from "../src/lib/seed";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}));

const artifact: SnapshotArtifact = {
  id: "simulated-artifact",
  taskId: "simulated-task",
  employeeId: "alex",
  title: "Simulated deliverable fixture",
  hash: "a".repeat(64),
  version: 3,
  status: "in_review",
  createdAt: "2026-12-09T00:00:00.000Z",
  simulated: true,
};
const expectedUrl = `/api/artifacts/simulated-artifact?version=3&hash=${artifact.hash}`;

describe("Deliverable version-bound requests", () => {
  it("uses the advertised version and checksum for both row download and preview download", () => {
    const data: Snapshot = { ...makeSeed(), artifacts: [artifact] };
    const row = renderToStaticMarkup(<Deliverables data={data} />);
    const preview = renderToStaticMarkup(
      <ArtifactPreview artifact={artifact} />,
    );
    const escapedUrl = expectedUrl.replaceAll("&", "&amp;");
    expect(artifactVersionUrl(artifact)).toBe(expectedUrl);
    expect(row).toContain(`href="${escapedUrl}"`);
    expect(preview).toContain(`href="${escapedUrl}"`);
    expect(row).not.toContain('href="/api/artifacts/simulated-artifact"');
    expect(row).toMatch(/<td[^>]*>3<\/td>/);
    expect(row).toContain("Simulation");
    expect(preview).toContain(`SHA-256 ${artifact.hash}`);
  });

  it("encodes the path identity instead of allowing IDs to add URL segments or parameters", () => {
    const url = new URL(
      artifactVersionUrl({ ...artifact, id: "fixture/segment?version=999" }),
      "http://127.0.0.1",
    );
    expect(url.pathname).toBe(
      "/api/artifacts/fixture%2Fsegment%3Fversion%3D999",
    );
    expect(url.searchParams.get("version")).toBe("3");
    expect(url.searchParams.get("hash")).toBe(artifact.hash);
  });

  it("describes the actual empty state without implying work has executed", () => {
    const html = renderToStaticMarkup(
      <Deliverables data={{ ...makeSeed(), artifacts: [] }} />,
    );
    expect(html).toMatch(/<h1[^>]*>Deliverables<\/h1>/);
    expect(html).toContain("No deliverables yet");
    expect(html).toContain("Simulated outputs are labeled.");
    expect(html).not.toContain("deliverable-row");
  });
});

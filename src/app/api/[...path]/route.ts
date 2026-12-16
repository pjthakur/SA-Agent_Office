import { NextResponse } from "next/server";
import { z } from "zod";
import {
  assertLocal,
  authenticateCode,
  createSessionCookie,
  isAuthenticated,
} from "../../../lib/auth";
import {
  readState,
  dataDir,
  readStateChangeToken,
  readStateStamp,
} from "../../../lib/store";
import { stateEventStream } from "../../../lib/state-events";
import {
  readArtifactFile,
  summarizeArtifact,
} from "../../../lib/artifact-files";
import { workFolderZip } from "../../../lib/work-folder";
import { changeTaskQueue } from "../../../lib/task-queue";
import { recordedArtifactVersions } from "../../../lib/artifact-versions";
import * as domain from "../../../lib/domain";
import * as milestones from "../../../lib/milestones";
import * as engine from "../../../lib/engine";
import { getRuntimeHealth } from "../../../lib/runtime";
import { workerSeats } from "../../../lib/roster";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const loginAttempts = new Map<string, { count: number; since: number }>();
let healthCache:
  | { at: number; value: Awaited<ReturnType<typeof getRuntimeHealth>> }
  | undefined;
async function health() {
  if (!healthCache || Date.now() - healthCache.at > 20000)
    healthCache = { at: Date.now(), value: await getRuntimeHealth() };
  return healthCache.value;
}
const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const identifier = z.string().trim().min(1).max(120);
/** Bound the streamed bytes before JSON parsing, including chunked requests. */
async function readBody(req: Request): Promise<string | undefined> {
  const reader = req.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0,
    body = "";
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      bytes += next.value.byteLength;
      if (bytes > 2_000_000) {
        await reader.cancel();
        return undefined;
      }
      body += decoder.decode(next.value, { stream: true });
    }
    return body + decoder.decode();
  } finally {
    reader.releaseLock();
  }
}
export async function GET(
  req: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  try {
    assertLocal(req);
    const route = (await params).path.join("/");
    if (route === "auth") return json({ authenticated: isAuthenticated(req) });
    if (!isAuthenticated(req))
      return json({ error: "Sign in with your local access code." }, 401);
    if (route === "health") return json(await health());
    if (route === "state") {
      const s = readState();
      return json({
        ...s,
        artifacts:
          new URL(req.url).searchParams.get("view") === "workspace"
            ? s.artifacts.map(summarizeArtifact)
            : s.artifacts,
        workerOnline:
          !!s.settings.workerHeartbeat &&
          Date.now() - Date.parse(s.settings.workerHeartbeat) < 15000,
      });
    }
    if (route === "events") {
      const stream = stateEventStream(req.signal, {
        token: readStateChangeToken,
        stamp: readStateStamp,
        authorized: () => isAuthenticated(req),
      });
      return new Response(stream, {
        headers: {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
        },
      });
    }
    if (route.startsWith("artifacts/")) {
      const [, id, section, requestedVersion, ...extra] = route.split("/");
      const s = readState();
      const artifact = s.artifacts.find((item) => item.id === id);
      if (!artifact) return json({ error: "Deliverable not found" }, 404);
      const expected = new URL(req.url).searchParams;
      let identity = { id, version: artifact.version, hash: artifact.hash };
      if (section !== undefined) {
        if (section !== "versions" || !requestedVersion || extra.length) {
          return json({ error: "Version not found." }, 404);
        }
        const revision = recordedArtifactVersions(
          artifact,
          s.events,
          s.reviews,
        ).find(
          (entry) =>
            String(entry.version) === requestedVersion &&
            entry.hash === expected.get("hash"),
        );
        if (!revision)
          return json(
            { error: "This file version is not in the workspace record." },
            404,
          );
        identity = { id, ...revision };
      } else if (
        (expected.has("version") &&
          expected.get("version") !== String(artifact.version)) ||
        (expected.has("hash") && expected.get("hash") !== artifact.hash)
      ) {
        return json(
          { error: "The selected deliverable version has changed." },
          409,
        );
      }
      const content = readArtifactFile(dataDir, identity);
      return new Response(new Uint8Array(content), {
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Content-Disposition": `attachment; filename="${id}${section ? `-v${identity.version}` : ""}.txt"`,
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "no-store",
        },
      });
    }
    if (route.startsWith("work/")) {
      const [, id, file, ...extra] = route.split("/");
      const folder =
        file === "folder.zip" && !extra.length
          ? workFolderZip(readState(), id)
          : undefined;
      if (!folder) return json({ error: "Work not found" }, 404);
      return new Response(new Uint8Array(folder.data), {
        headers: {
          "Content-Type": "application/zip",
          "Content-Disposition": `attachment; filename="work.zip"; filename*=UTF-8''${encodeURIComponent(folder.filename)}`,
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "no-store",
        },
      });
    }
    if (route === "briefing") {
      const s = readState();
      return json({
        company: "scalableAnnotations",
        founder: "Priyansh Jadon",
        permanentCOO: "Kuchu Puchu",
        integration: "Manual handoff. Dot not connected.",
        generatedAt: new Date().toISOString(),
        workerSeats: workerSeats(s.employees),
        employees: s.employees.map(
          ({ id, name, designation, status, skills }) => ({
            id,
            name,
            designation,
            status,
            skills,
          }),
        ),
        projects: s.projects,
        blockers: s.tasks.filter((t) =>
          ["blocked", "failed", "quota_limited"].includes(t.status),
        ),
        approvals: s.approvals.filter((a) => a.status === "pending"),
        deliverables: s.artifacts.map(({ id, title, status, simulated }) => ({
          id,
          title,
          status,
          simulated,
        })),
      });
    }
    return json({ error: "Route not found" }, 404);
  } catch (e) {
    return json(
      { error: e instanceof Error ? e.message : "Request failed" },
      400,
    );
  }
}
export async function POST(req: Request) {
  try {
    assertLocal(req, true);
    if (
      req.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !==
      "application/json"
    )
      return json(
        { error: "Use application/json for management requests" },
        415,
      );
    const length = req.headers.get("content-length");
    if (length && !/^\d+$/.test(length))
      return json({ error: "Invalid Content-Length" }, 400);
    if (Number(length || 0) > 2_000_000)
      return json({ error: "Request exceeds 2 MB" }, 413);
    const raw = await readBody(req);
    if (raw === undefined) return json({ error: "Request exceeds 2 MB" }, 413);
    const body = z
      .object({
        type: z.string().min(1).max(80),
        payload: z.unknown().optional(),
      })
      .strict()
      .parse(JSON.parse(raw));
    if (body.type === "login") {
      const entry = loginAttempts.get("local") || {
        count: 0,
        since: Date.now(),
      };
      if (Date.now() - entry.since > 60000) {
        entry.count = 0;
        entry.since = Date.now();
      }
      if (++entry.count > 10)
        return json(
          { error: "Too many attempts. Try again in one minute." },
          429,
        );
      loginAttempts.set("local", entry);
      if (!authenticateCode(body.payload))
        return json({ error: "The local access code is incorrect." }, 401);
      loginAttempts.delete("local");
      const res = json({ ok: true });
      res.headers.set(
        "Set-Cookie",
        createSessionCookie(new URL(req.url).protocol === "https:"),
      );
      return res;
    }
    if (!isAuthenticated(req))
      return json({ error: "Founder sign-in required" }, 401);
    const p = z.record(z.string(), z.unknown()).parse(body.payload ?? {});
    let result: unknown;
    switch (body.type) {
      case "employee.hire": {
        if ("cloneFromId" in p) {
          const clone = z
            .object({
              cloneFromId: identifier,
              name: z.string().trim().min(1).max(240).optional(),
              count: z.literal(1).optional(),
            })
            .strict()
            .parse(p);
          result = [
            domain.updateEmployee(clone.cloneFromId, {
              action: "clone",
              ...(clone.name ? { name: clone.name } : {}),
            }),
          ];
        } else result = domain.hireEmployees(p);
        break;
      }
      case "employee.update": {
        const { id, ...changes } = p;
        result = domain.updateEmployee(identifier.parse(id), changes);
        break;
      }
      case "employee.restore": {
        const change = z
          .object({ id: identifier, version: z.number().int().positive() })
          .strict()
          .parse(p);
        result = domain.restoreEmployee(change.id, change.version);
        break;
      }
      case "department.create":
        result = domain.createDepartment(p);
        break;
      case "department.update": {
        const { id, ...changes } = p;
        result = domain.updateDepartment(identifier.parse(id), changes);
        break;
      }
      case "project.create":
        result = domain.createProject(p);
        break;
      case "project.brief":
        result = domain.saveProjectBrief(p);
        break;
      case "milestone.create":
        result = milestones.createMilestone(p);
        break;
      case "milestone.update":
        result = milestones.updateMilestone(p);
        break;
      case "milestone.delete":
        result = milestones.deleteMilestone(p);
        break;
      case "task.milestone":
        result = milestones.setTaskMilestone(p);
        break;
      case "knowledge.save":
        result = domain.saveKnowledge(p);
        break;
      case "task.queue":
        result = changeTaskQueue(p);
        break;
      case "task.create":
        result = domain.createTask(p);
        break;
      case "workflow.save":
        result = engine.saveWorkflow(p);
        break;
      case "workflow.start": {
        const start = z
          .object({
            id: identifier,
            simulated: z.boolean(),
            name: z.string().trim().max(120).optional(),
            projectId: identifier.optional(),
            expectedVersion: z.number().int().positive().optional(),
            expectedBriefVersion: z.number().int().positive().optional(),
          })
          .strict()
          .parse(p);
        result = engine.startWorkflow(start.id, {
          simulated: start.simulated,
          name: start.name,
          projectId: start.projectId,
          expectedVersion: start.expectedVersion,
          expectedBriefVersion: start.expectedBriefVersion,
          // Probed now, not read from the cached status. No model request is made.
          subscriptionVerified:
            !start.simulated && (await getRuntimeHealth()).subscriptionVerified,
        });
        break;
      }
      case "run.control": {
        const control = z
          .object({
            id: identifier,
            action: z.enum(["pause", "resume", "cancel"]),
          })
          .strict()
          .parse(p);
        result = engine.controlRun(control.id, control.action);
        break;
      }
      case "work.finish":
        result = engine.finishWork(p);
        break;
      case "work.reopen": {
        const work = z.object({ id: identifier }).strict().parse(p);
        result = engine.reopenWork(work.id);
        break;
      }
      case "approval.resolve": {
        const approval = z
          .object({
            id: identifier,
            approved: z.boolean(),
            reason: z.string().max(5000).optional(),
          })
          .strict()
          .parse(p);
        result = engine.resolveApproval(
          approval.id,
          approval.approved,
          approval.reason,
        );
        break;
      }
      case "settings.update":
        result = engine.updateSettings(p);
        healthCache = undefined;
        break;
      case "task.retry": {
        const task = z.object({ id: identifier }).strict().parse(p);
        result = engine.retryTask(task.id);
        break;
      }
      case "task.cancel": {
        const task = z.object({ id: identifier }).strict().parse(p);
        result = engine.cancelTask(task.id);
        break;
      }
      default:
        return json({ error: "Unknown operation" }, 400);
    }
    return json({ ok: true, result });
  } catch (e) {
    return json(
      { error: e instanceof Error ? e.message : "Request failed" },
      400,
    );
  }
}

import { DatabaseSync } from "node:sqlite";
import { lstatSync } from "node:fs";
import { ensurePrivateDirectory, protectPrivateFile } from "./private-files";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
import type { Event, State } from "./contracts";
import { makeSeed } from "./seed";
import { resolveStoragePaths } from "./storage-paths.mjs";

export const { dataDir, workspaceDir } = resolveStoragePaths();
let connection: DatabaseSync | undefined;

function enableWAL(database: DatabaseSync): void {
  // SQLite may return BUSY immediately while two fresh connections both switch
  // journal modes, even with busy_timeout. Retry only this short startup race.
  const deadline = Date.now() + 10000;
  const wait = new Int32Array(new SharedArrayBuffer(4));
  while (true) {
    try {
      database.exec("PRAGMA journal_mode=WAL;");
      return;
    } catch (error) {
      if (
        (error as { errcode?: number }).errcode !== 5 ||
        Date.now() >= deadline
      )
        throw error;
      Atomics.wait(wait, 0, 0, 25);
    }
  }
}

export function assertStateInvariants(state: State): void {
  const coos = state.employees.filter((e) => e.id === "coo");
  if (
    coos.length !== 1 ||
    coos[0].name !== "Kuchu Puchu" ||
    coos[0].designation !== "Chief Operating Officer" ||
    coos[0].kind !== "dot"
  )
    throw new Error(
      "The permanent COO record must remain Kuchu Puchu, the existing ChatGPT Dot.",
    );
  const founder = state.employees.filter((e) => e.id === "founder");
  if (founder.length !== 1 || founder[0].kind !== "human")
    throw new Error("The human founder record is protected.");
  const ids = new Set<string>();
  for (const e of state.employees) {
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(e.id))
      throw new Error("Employee identity is not a safe workspace name.");
    if (ids.has(e.id)) throw new Error("Employee identities must be unique.");
    ids.add(e.id);
    if (e.id !== "coo" && isCOO(e.designation))
      throw new Error("COO is reserved exclusively for Kuchu Puchu.");
  }
}

export function isCOO(title: string): boolean {
  const words = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  const compact = words.replaceAll(" ", "");
  return (
    /(^|\s)c\s*o\s*o($|\s)/.test(words) ||
    compact.includes("chiefoperatingofficer") ||
    compact.includes("chiefoperationsofficer")
  );
}

function db(): DatabaseSync {
  if (connection) return connection;
  ensurePrivateDirectory(dataDir);
  ensurePrivateDirectory(workspaceDir);
  for (const name of [
    "company.sqlite",
    "company.sqlite-wal",
    "company.sqlite-shm",
  ]) {
    const file = resolve(dataDir, name);
    try {
      lstatSync(file);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") continue;
      throw error;
    }
    try {
      protectPrivateFile(file);
    } catch (error) {
      // A sibling SQLite connection may remove an unused sidecar during normal close.
      if (
        name !== "company.sqlite" &&
        (error as NodeJS.ErrnoException).code === "ENOENT"
      )
        continue;
      throw error;
    }
  }
  const databaseFile = resolve(dataDir, "company.sqlite");
  const database = new DatabaseSync(databaseFile);
  protectPrivateFile(databaseFile);
  database.exec("PRAGMA busy_timeout=10000; PRAGMA foreign_keys=ON;");
  enableWAL(database);
  database.exec(`CREATE TABLE IF NOT EXISTS company_state (id INTEGER PRIMARY KEY CHECK(id=1), document TEXT NOT NULL CHECK(json_valid(document)));
    CREATE TABLE IF NOT EXISTS app_migrations (migration_key TEXT PRIMARY KEY, applied_at TEXT NOT NULL);
    CREATE TRIGGER IF NOT EXISTS protect_company_executives_update BEFORE UPDATE ON company_state BEGIN
      SELECT CASE WHEN (SELECT count(*) FROM json_each(NEW.document,'$.employees') WHERE json_extract(value,'$.id')='coo') != 1 OR (SELECT count(*) FROM json_each(NEW.document,'$.employees') WHERE json_extract(value,'$.id')='coo' AND json_extract(value,'$.name')='Kuchu Puchu' AND json_extract(value,'$.designation')='Chief Operating Officer' AND json_extract(value,'$.kind')='dot') != 1 THEN RAISE(ABORT,'Permanent COO invariant') END;
      SELECT CASE WHEN EXISTS (SELECT 1 FROM json_each(NEW.document,'$.employees') WHERE json_extract(value,'$.id')!='coo' AND (lower(trim(json_extract(value,'$.designation')))='coo' OR lower(json_extract(value,'$.designation')) LIKE '% coo%' OR lower(json_extract(value,'$.designation')) LIKE 'coo %' OR replace(replace(replace(lower(json_extract(value,'$.designation')),' ',''),'-',''),'.','') LIKE '%chiefoperatingofficer%' OR replace(replace(replace(lower(json_extract(value,'$.designation')),' ',''),'-',''),'.','') LIKE '%chiefoperationsofficer%')) THEN RAISE(ABORT,'COO title is reserved') END;
      SELECT CASE WHEN (SELECT count(*) FROM json_each(NEW.document,'$.employees') WHERE json_extract(value,'$.id')='founder' AND json_extract(value,'$.kind')='human') != 1 THEN RAISE(ABORT,'Founder invariant') END;
    END;
    CREATE TRIGGER IF NOT EXISTS protect_company_executives_insert BEFORE INSERT ON company_state BEGIN
      SELECT CASE WHEN (SELECT count(*) FROM json_each(NEW.document,'$.employees') WHERE json_extract(value,'$.id')='coo') != 1 OR (SELECT count(*) FROM json_each(NEW.document,'$.employees') WHERE json_extract(value,'$.id')='coo' AND json_extract(value,'$.name')='Kuchu Puchu' AND json_extract(value,'$.designation')='Chief Operating Officer' AND json_extract(value,'$.kind')='dot') != 1 THEN RAISE(ABORT,'Permanent COO invariant') END;
      SELECT CASE WHEN EXISTS (SELECT 1 FROM json_each(NEW.document,'$.employees') WHERE json_extract(value,'$.id')!='coo' AND (lower(trim(json_extract(value,'$.designation')))='coo' OR lower(json_extract(value,'$.designation')) LIKE '% coo%' OR lower(json_extract(value,'$.designation')) LIKE 'coo %' OR replace(replace(replace(lower(json_extract(value,'$.designation')),' ',''),'-',''),'.','') LIKE '%chiefoperatingofficer%' OR replace(replace(replace(lower(json_extract(value,'$.designation')),' ',''),'-',''),'.','') LIKE '%chiefoperationsofficer%')) THEN RAISE(ABORT,'COO title is reserved') END;
      SELECT CASE WHEN (SELECT count(*) FROM json_each(NEW.document,'$.employees') WHERE json_extract(value,'$.id')='founder' AND json_extract(value,'$.kind')='human') != 1 THEN RAISE(ABORT,'Founder invariant') END;
    END;
    CREATE TRIGGER IF NOT EXISTS protect_company_executives_delete BEFORE DELETE ON company_state BEGIN SELECT RAISE(ABORT,'Company state cannot be deleted'); END;`);
  // The web process and worker may start together. Seed, re-read and migrate
  // under one write lock so neither can overwrite the other's latest records.
  let state: State;
  database.exec("BEGIN IMMEDIATE");
  try {
    const initial = makeSeed();
    database
      .prepare("INSERT OR IGNORE INTO company_state(id,document) VALUES (1,?)")
      .run(JSON.stringify(initial));
    database.exec(`UPDATE company_state
      SET document = json_set(document, '$.milestones', json('[]'), '$.revision', json_extract(document, '$.revision') + 1)
      WHERE id = 1 AND json_type(document, '$.milestones') IS NULL`);
    const stored = database
      .prepare("SELECT document FROM company_state WHERE id=1")
      .get() as { document: string };
    state = JSON.parse(stored.document) as State;
    assertStateInvariants(state);
    // A new library ID set is a new one-time migration. Existing IDs are never
    // replaced, including customized defaults and user-created workflows.
    const migrationKey =
      "default-workflow-library-v1:" +
      initial.workflows
        .map((workflow) => workflow.id)
        .sort()
        .join(",");
    const applied = database
      .prepare("SELECT migration_key FROM app_migrations WHERE migration_key=?")
      .get(migrationKey);
    if (!applied) {
      const existingIds = new Set(
        state.workflows.map((workflow) => workflow.id),
      );
      const missing = initial.workflows.filter(
        (workflow) => !existingIds.has(workflow.id),
      );
      if (missing.length) {
        state.workflows.push(...structuredClone(missing));
        appendEvent(
          state,
          "workflows.defaults_added",
          `${missing.length} new default workflow template(s) added. Existing workflows and company records were preserved.`,
          { metadata: { workflowIds: missing.map((workflow) => workflow.id) } },
        );
        state.revision++;
        if (state.events.length > 10000)
          state.events = state.events.slice(-10000);
        database
          .prepare("UPDATE company_state SET document=? WHERE id=1")
          .run(JSON.stringify(state));
      }
      database
        .prepare(
          "INSERT INTO app_migrations(migration_key,applied_at) VALUES (?,?)",
        )
        .run(migrationKey, new Date().toISOString());
    }
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    database.close();
    throw error;
  }
  for (const employee of state.employees)
    ensurePrivateDirectory(workspaceDir, employee.id);
  connection = database;
  return database;
}

export function readState(): State {
  const row = db()
    .prepare("SELECT document FROM company_state WHERE id=1")
    .get() as { document: string };
  const state = JSON.parse(row.document) as State;
  assertStateInvariants(state);
  return state;
}

/** Compare tokens only within this process/connection. No company JSON is loaded. */
export function readStateChangeToken(): string {
  const row = db()
    .prepare(
      "SELECT data_version, total_changes() AS local_changes FROM pragma_data_version",
    )
    .get() as { data_version: number; local_changes: number };
  // data_version detects other connections; total_changes also detects our own.
  return `${row.data_version}:${row.local_changes}`;
}

export interface StateStamp {
  revision: number;
  workerHeartbeat?: string;
}
/** Small scalar projection used by SSE; it never allocates the full JS state. */
export function readStateStamp(): StateStamp {
  const row = db()
    .prepare(
      "SELECT json_extract(document,'$.revision') AS revision, json_extract(document,'$.settings.workerHeartbeat') AS heartbeat FROM company_state WHERE id=1",
    )
    .get() as { revision: number; heartbeat: string | null };
  return {
    revision: row.revision,
    workerHeartbeat: row.heartbeat || undefined,
  };
}

/** Liveness is not a business mutation. Keep it in the backed-up JSON shape. */
export function writeWorkerHeartbeat(
  workerId: string,
  timestamp = new Date().toISOString(),
): boolean {
  if (
    !/^[a-zA-Z0-9_-]{1,120}$/.test(workerId) ||
    !Number.isFinite(Date.parse(timestamp))
  )
    throw new Error("Invalid worker heartbeat.");
  const result = db()
    .prepare(
      "UPDATE company_state SET document=json_set(document,'$.settings.workerHeartbeat',?) WHERE id=1 AND json_extract(document,'$.settings.workerId')=? AND coalesce(json_extract(document,'$.settings.workerHeartbeat'),'')!=?",
    )
    .run(timestamp, workerId, timestamp);
  return Number(result.changes) > 0;
}

/** All state writes use one short synchronous SQLite transaction. Never await inside fn. */
export function mutateState<T>(fn: (state: State) => T): T {
  const database = db();
  database.exec("BEGIN IMMEDIATE");
  try {
    const row = database
      .prepare("SELECT document FROM company_state WHERE id=1")
      .get() as { document: string };
    const state = JSON.parse(row.document) as State;
    const result = fn(state);
    if (result && typeof (result as { then?: unknown }).then === "function")
      throw new Error("State transactions must be synchronous.");
    assertStateInvariants(state);
    if (JSON.stringify(state) === row.document) {
      database.exec("COMMIT");
      return result;
    }
    state.revision++;
    if (state.events.length > 10000) state.events = state.events.slice(-10000);
    database
      .prepare("UPDATE company_state SET document=? WHERE id=1")
      .run(JSON.stringify(state));
    database.exec("COMMIT");
    return result;
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

export function appendEvent(
  state: State,
  type: string,
  message: string,
  details: Partial<Event> = {},
): Event {
  const event: Event = {
    ...details,
    id: randomUUID(),
    timestamp: new Date().toISOString(),
    type,
    message,
  };
  state.events.push(event);
  return event;
}

export function closeStore(): void {
  connection?.close();
  connection = undefined;
}

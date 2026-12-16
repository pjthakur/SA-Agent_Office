import type { Snapshot } from "./contracts";

export type SearchKind = "task" | "project" | "person" | "page" | "deliverable";
export type SearchFilter = "all" | SearchKind;
export type PaletteFilter = SearchFilter | "action";

const commands = [
  {
    form: "task",
    label: "Create assignment",
    keywords: "new add task assign work",
  },
  {
    form: "project",
    label: "New project",
    keywords: "create add start project",
  },
  {
    form: "hire",
    label: "Hire employees",
    keywords: "new create add person people bulk hire recruit employee",
  },
  {
    form: "department",
    label: "New department",
    keywords: "create add department",
  },
  {
    form: "knowledge",
    label: "Add company knowledge",
    keywords: "new create save knowledge entry document guidance",
  },
] as const;

export type WorkspaceForm = (typeof commands)[number]["form"];
interface ActionResult {
  key: string;
  kind: "action";
  form: WorkspaceForm;
  label: string;
}
export interface SearchPage {
  label: string;
  href: string;
}
export interface SearchResult {
  key: string;
  kind: SearchKind;
  label: string;
  description: string;
  href: string;
  status?: string;
  simulated?: boolean;
}
interface IndexedResult extends SearchResult {
  haystack: string;
  order: number;
}

export function recordHref(
  kind: "task" | "project" | "person" | "deliverable",
  id: string,
): string {
  const section = {
    task: "tasks",
    project: "projects",
    person: "employees",
    deliverable: "deliverables",
  }[kind];
  return `/${section}/${encodeURIComponent(id)}`;
}

/** Read exact record selection from a route rather than mutable dialog state. */
export function recordIdFromPath(
  path: string,
  section: "tasks" | "projects" | "deliverables" | "archive",
): string | null {
  const parts = path.split("/").filter(Boolean);
  if (parts.length !== 2 || parts[0] !== section) return null;
  try {
    return decodeURIComponent(parts[1]) || null;
  } catch {
    return null;
  }
}

const normalize = (value: string) =>
  value.toLocaleLowerCase().replaceAll("_", " ").replace(/\s+/g, " ").trim();

export function searchWorkspace(
  data: Snapshot,
  pages: readonly SearchPage[],
  query: string,
  filter: SearchFilter = "all",
): SearchResult[] {
  const entries: IndexedResult[] = [];
  const employeeNames = new Map(
    data.employees.map((employee) => [employee.id, employee.name]),
  );
  const projectNames = new Map(
    data.projects.map((project) => [project.id, project.name]),
  );
  const departmentNames = new Map(
    data.departments.map((department) => [department.id, department.name]),
  );
  for (const [index, page] of pages.entries()) {
    if (!page.href.startsWith("/") || page.href.startsWith("//")) continue;
    entries.push({
      key: `page:${page.href}`,
      kind: "page",
      label: page.label,
      description: "Workspace page",
      href: page.href,
      haystack: normalize(`${page.label} ${page.href} page navigation`),
      order: index,
    });
  }
  for (const [index, employee] of data.employees.entries()) {
    const department = departmentNames.get(employee.departmentId) || "";
    entries.push({
      key: `person:${employee.id}`,
      kind: "person",
      label: employee.name,
      description: employee.designation,
      status: employee.status,
      href: recordHref("person", employee.id),
      haystack: normalize(
        `${employee.id} ${employee.name} ${employee.designation} ${department} ${employee.skills.join(" ")} ${employee.status} person employee people`,
      ),
      order: index,
    });
  }
  for (const [index, project] of data.projects.entries()) {
    entries.push({
      key: `project:${project.id}`,
      kind: "project",
      label: project.name,
      description: project.objective,
      status: project.status,
      href: recordHref("project", project.id),
      haystack: normalize(
        `${project.id} ${project.name} ${project.objective} ${project.status} project`,
      ),
      order: -index,
    });
  }
  for (const [index, task] of data.tasks.entries()) {
    const employee = employeeNames.get(task.employeeId) || task.employeeId;
    const project =
      projectNames.get(task.projectId ?? "") || "Standalone assignment";
    entries.push({
      key: `task:${task.id}`,
      kind: "task",
      label: task.title,
      description: `${employee}, ${project}`,
      status: task.status,
      simulated: task.simulated,
      href: recordHref("task", task.id),
      haystack: normalize(
        `${task.id} ${task.title} ${task.instructions} ${task.requiredSkills.join(" ")} ${employee} ${project} ${task.status} ${task.stage} ${task.simulated ? "simulation simulated" : "Claude"} task assignment`,
      ),
      order: -index,
    });
  }
  for (const [index, artifact] of data.artifacts.entries()) {
    const owner =
      employeeNames.get(artifact.employeeId) ||
      (artifact.employeeId === "system"
        ? "System workflow"
        : artifact.employeeId);
    const project = projectNames.get(artifact.projectId ?? "");
    const description = [owner, project, `v${artifact.version}`]
      .filter(Boolean)
      .join(", ");
    entries.push({
      key: `deliverable:${artifact.id}`,
      kind: "deliverable",
      label: artifact.title,
      description,
      status: artifact.status,
      simulated: artifact.simulated,
      href: recordHref("deliverable", artifact.id),
      haystack: normalize(
        `${artifact.id} ${artifact.title} ${description} ${artifact.status} ${artifact.simulated ? "simulation simulated" : ""} deliverable file output`,
      ),
      order: -index,
    });
  }
  const normalized = normalize(query);
  const terms = normalized.split(" ").filter(Boolean);
  const categoryOrder = {
    task: 0,
    project: 1,
    page: 2,
    person: 3,
    deliverable: 4,
  };
  const score = (entry: IndexedResult) => {
    const label = normalize(entry.label);
    if (!normalized)
      return entry.kind === "task" &&
        [
          "working",
          "blocked",
          "failed",
          "quota_limited",
          "awaiting_approval",
        ].includes(entry.status || "")
        ? 10
        : 0;
    return label === normalized
      ? 100
      : label.startsWith(normalized)
        ? 80
        : label.includes(normalized)
          ? 60
          : terms.every((term) => label.includes(term))
            ? 40
            : 0;
  };
  const matching = entries.filter(
    (entry) =>
      (filter === "all" || entry.kind === filter) &&
      terms.every((term) => entry.haystack.includes(term)),
  );
  // Keep related rows together, but let a direct record match lead its group.
  // A person's own name should rank ahead of tasks that mention that person.
  const bestScore: Record<SearchKind, number> = {
    task: 0,
    project: 0,
    person: 0,
    page: 0,
    deliverable: 0,
  };
  if (normalized) {
    for (const entry of matching) {
      bestScore[entry.kind] = Math.max(bestScore[entry.kind], score(entry));
    }
  }
  matching.sort(
    (a, b) =>
      bestScore[b.kind] - bestScore[a.kind] ||
      categoryOrder[a.kind] - categoryOrder[b.kind] ||
      score(b) - score(a) ||
      a.order - b.order,
  );
  const counts: Partial<Record<SearchKind, number>> = {};
  return matching
    .filter((entry) => {
      const count = counts[entry.kind] || 0;
      const limit = filter === "all" ? 6 : 24;
      counts[entry.kind] = count + 1;
      return count < limit;
    })
    .map(({ haystack: _haystack, order: _order, ...result }) => result);
}

export function searchPalette(
  data: Snapshot,
  pages: readonly SearchPage[],
  query: string,
  filter: PaletteFilter,
): (SearchResult | ActionResult)[] {
  if (filter !== "all" && filter !== "action") {
    return searchWorkspace(data, pages, query, filter);
  }
  const normalized = normalize(query);
  const terms = normalized.split(" ").filter(Boolean);
  const actions = commands
    .filter((command) => {
      const text = normalize(`${command.label} ${command.keywords}`);
      return terms.every((term) => text.includes(term));
    })
    .map((command): ActionResult => ({
      kind: "action",
      key: `action:${command.form}`,
      label: command.label,
      form: command.form,
    }));
  if (filter === "action") return actions;
  const records = searchWorkspace(data, pages, query);
  if (!normalized) return [...actions.slice(0, 3), ...records];
  return /^(new|create|add|assign|hire|recruit|bulk|start|save)\b/.test(
    normalized,
  )
    ? [...actions, ...records]
    : [...records, ...actions];
}

export function moveSearchSelection(
  current: number,
  direction: 1 | -1,
  total: number,
): number {
  if (total <= 0) return 0;
  return (current + direction + total) % total;
}

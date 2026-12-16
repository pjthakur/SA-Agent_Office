import type { WorkflowSettings } from "./workflow-settings";
import type {
  FailedSectionCheck,
  ProjectBrief,
  RunBrief,
  TaskScope,
} from "./project-brief";

export type Model = "auto" | "haiku" | "sonnet" | "opus";
export type EmployeeStatus =
  "ready" | "paused" | "suspended" | "archived" | "awaiting_approval";
export interface Appearance {
  skin: string;
  hair: string;
  shirt: string;
  glasses: boolean;
  style: number;
}
export interface EmployeeConfig {
  designation: string;
  departmentId: string;
  managerId: string;
  responsibilities: string[];
  skills: string[];
  personality: string;
  instructions: string;
  permissions: string[];
  model: Model;
  effort: "low" | "medium" | "high";
  maxConcurrent: number;
}
export interface ConfigVersion {
  version: number;
  createdAt: string;
  reason: string;
  config: EmployeeConfig;
}
export interface TemporaryRole {
  id: string;
  projectId: string;
  title: string;
  instructions: string;
  expiresAt?: string;
}
export interface Employee extends EmployeeConfig {
  id: string;
  name: string;
  kind: "claude" | "dot" | "human";
  status: EmployeeStatus;
  employmentType: "permanent" | "temporary";
  version: number;
  history: ConfigVersion[];
  appearance: Appearance;
  workstation: { x: number; y: number };
  memory: string[];
  temporaryRoles: TemporaryRole[];
  createdAt: string;
  readiness: string[];
}
export interface Department {
  id: string;
  name: string;
  description: string;
  color: string;
  headId?: string;
  archived?: boolean;
}
export interface RoleTemplate {
  id: string;
  title: string;
  departmentId: string;
  responsibilities: string[];
  skills: string[];
  instructions: string;
  approved: boolean;
}
export interface Project {
  id: string;
  name: string;
  objective: string;
  status: "active" | "paused" | "completed";
  createdAt: string;
  /** Optional. Workflow runs for this project use it when present. */
  brief?: ProjectBrief;
  /** Last brief version used, so a removed brief never reuses a number. */
  briefRevision?: number;
}
export interface Milestone {
  id: string;
  projectId: string;
  title: string;
  description: string;
  dueDate: string | null;
  status: "open" | "reached" | "missed" | "cancelled";
  createdAt: string;
}
export type TaskStatus =
  | "queued"
  | "held"
  | "working"
  | "completed"
  | "failed"
  | "blocked"
  | "paused"
  | "quota_limited"
  | "awaiting_approval"
  | "cancelled";
export type TaskStage = "production" | "review" | "audit" | "correction";
export interface ContextSnapshot {
  employeeVersion: number;
  prompt: string;
  references: string[];
  permissions: string[];
  capturedAt: string;
}
/** Token counts Claude returned with a result. No prices, no account data. */
export interface AttemptUsage {
  attempt: number;
  at: string;
  model?: string;
  /** Instructions sent fresh, without anything read from or written to cache. */
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  /** Everything in the context window for a single-turn answer. */
  context?: number;
  contextWindow?: number;
  durationMs?: number;
}
export interface Task {
  id: string;
  title: string;
  instructions: string;
  acceptanceCriteria: string;
  requiredSkills: string[];
  dependsOn?: string[];
  employeeId: string;
  projectId?: string;
  milestoneId?: string;
  runId?: string;
  nodeId?: string;
  stage: TaskStage;
  status: TaskStatus;
  priority: number;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  attempts: number;
  maxAttempts: number;
  timeoutSeconds: number;
  inputArtifactIds: string[];
  artifactId?: string;
  error?: string;
  model: Model;
  chosenModel?: string;
  routingReason?: string;
  context: ContextSnapshot;
  leaseOwner?: string;
  leaseExpiresAt?: string;
  requiresApproval?: boolean;
  simulated: boolean;
  /** Present only in runs started from a project brief. */
  scope?: TaskScope;
  /** Rules the saved file broke. The file never went to review. */
  failedCheck?: FailedSectionCheck;
  /** What an explicit retry after a failed check must fix. */
  rework?: string;
  /** Other files of the run an auditor compares against, without a verdict. */
  comparisonArtifactIds?: string[];
  /** What Claude reported for each attempt. Absent for simulations and old work. */
  usage?: AttemptUsage[];
  /** Set only by the founder. Files a one-off task away without changing it. */
  finishedAt?: string;
}
export type NodeKind =
  | "start"
  | "assignment"
  | "review"
  | "audit"
  | "validation"
  | "approval"
  | "merge"
  | "end";
export interface WorkflowNode {
  id: string;
  type: NodeKind;
  label: string;
  position: { x: number; y: number };
  config: {
    count: number;
    employeeIds: string[];
    requiredSkills: string[];
    instructions: string;
    acceptanceCriteria: string;
    model: Model;
    approvalPolicy: "unanimous" | "majority";
    maxCorrections: number;
  };
}
export interface WorkflowEdge {
  id: string;
  source: string;
  target: string;
}
export interface Workflow {
  settings?: WorkflowSettings;
  id: string;
  name: string;
  description: string;
  version: number;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  createdAt: string;
}
export interface NodeRun {
  status:
    | "pending"
    | "running"
    | "completed"
    | "failed"
    | "awaiting_approval"
    | "blocked";
  taskIds: string[];
  artifactIds: string[];
  correctionCycle: number;
  error?: string;
}
export interface WorkflowRun {
  id: string;
  workflowId: string;
  workflowVersion: number;
  snapshot: Workflow;
  name: string;
  projectId?: string;
  status:
    | "running"
    | "paused"
    | "completed"
    | "failed"
    | "cancelled"
    | "awaiting_approval";
  nodes: Record<string, NodeRun>;
  simulated: boolean;
  createdAt: string;
  completedAt?: string;
  /** Set only by the founder. Ending a run never sets it. */
  finishedAt?: string;
  brief?: RunBrief;
}
export interface ArtifactRevision {
  version: number;
  hash: string;
}
export interface Artifact {
  priorVersions?: ArtifactRevision[];
  id: string;
  taskId: string;
  projectId?: string;
  runId?: string;
  employeeId: string;
  title: string;
  path: string;
  content: string;
  hash: string;
  version: number;
  status: "draft" | "in_review" | "approved" | "rejected";
  createdAt: string;
  simulated: boolean;
}
export interface Review {
  id: string;
  artifactId: string;
  artifactVersion: number;
  artifactHash: string;
  reviewerId: string;
  taskId: string;
  verdict: "pass" | "fail" | "blocked";
  score: number;
  summary: string;
  defects: {
    severity: "minor" | "major" | "critical";
    description: string;
    evidence: string;
    correction: string;
  }[];
  createdAt: string;
  simulated: boolean;
}
export interface Approval {
  id: string;
  title: string;
  taskId?: string;
  runId?: string;
  nodeId?: string;
  artifactIds: string[];
  artifactHashes: Record<string, string>;
  artifactVersions?: Record<string, number>;
  invalidatedAt?: string;
  priorDecision?: {
    status: "approved" | "rejected";
    reason?: string;
    resolvedAt?: string;
  };
  status: "pending" | "approved" | "rejected" | "invalidated";
  createdAt: string;
  resolvedAt?: string;
  reason?: string;
}
export interface Knowledge {
  id: string;
  title: string;
  content: string;
  scope: "company" | "employee" | "project";
  scopeId?: string;
  approved: boolean;
  createdAt: string;
}
export interface Event {
  id: string;
  timestamp: string;
  type: string;
  message: string;
  employeeId?: string;
  taskId?: string;
  runId?: string;
  metadata?: Record<string, unknown>;
}
export interface Settings {
  paused: boolean;
  emergencyStop: boolean;
  concurrency: number;
  intelligence:
    | "balanced"
    | "quality"
    | "efficiency"
    | "preservation"
    | "claude_only"
    | "manual";
  billingConfirmed: boolean;
  billingConfirmedAt?: string;
  runtimeEnabled: boolean;
  defaultModel: Model;
  workerHeartbeat?: string;
  workerId?: string;
  /** Set by a worker that can run project briefs. An older worker leaves it stale. */
  briefWorkerId?: string;
}
export interface State {
  revision: number;
  employees: Employee[];
  departments: Department[];
  roles: RoleTemplate[];
  projects: Project[];
  milestones: Milestone[];
  tasks: Task[];
  workflows: Workflow[];
  runs: WorkflowRun[];
  artifacts: Artifact[];
  reviews: Review[];
  approvals: Approval[];
  knowledge: Knowledge[];
  events: Event[];
  settings: Settings;
}
export interface RuntimeHealth {
  installed: boolean;
  version?: string;
  loggedIn: boolean;
  authMethod: string;
  subscriptionVerified: boolean;
  billingVerified: boolean;
  reason: string;
}
export type SnapshotArtifact = Omit<Artifact, "content" | "path"> & {
  content?: string;
  path?: string;
  storageLocation?: string;
};
export interface Snapshot extends Omit<State, "artifacts"> {
  artifacts: SnapshotArtifact[];
  runtime?: RuntimeHealth;
  workerOnline?: boolean;
}

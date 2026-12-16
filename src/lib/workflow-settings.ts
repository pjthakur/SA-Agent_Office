import { z } from "zod";

export const DEFAULT_WORKFLOW_PRIORITY = 2;
export const MAX_WORKER_CONCURRENCY = 2;

export const workflowSettingsSchema = z.strictObject({
  priority: z.number().int().min(0).max(10).optional(),
  maxConcurrent: z.number().int().min(1).max(MAX_WORKER_CONCURRENCY).optional(),
});

export type WorkflowSettings = z.infer<typeof workflowSettingsSchema>;

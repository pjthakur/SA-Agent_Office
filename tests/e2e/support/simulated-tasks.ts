import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, type Page } from "playwright/test";
import type { Snapshot, Task } from "../../../src/lib/contracts";

export async function workspace(page: Page, baseURL: string) {
  async function change<T>(type: string, payload: unknown): Promise<T> {
    const response = await page.request.post("/api/action", {
      headers: { Origin: new URL(baseURL).origin },
      data: { type, payload },
    });
    const body = await response.json();
    expect(response.ok(), body.error).toBe(true);
    return body.result;
  }
  await change(
    "login",
    readFileSync(
      path.resolve(".test-runtime/data/local-access-code"),
      "utf8",
    ).trim(),
  );
  const state = async (): Promise<Snapshot> =>
    (await page.request.get("/api/state?view=workspace")).json();
  const task = async (id: string) =>
    (await state()).tasks.find((item) => item.id === id)!;
  const create = (title: string, settings: Record<string, unknown> = {}) =>
    change<Task>("task.create", {
      title,
      instructions: "Write an explicitly simulated project note.",
      simulated: true,
      ...settings,
    });
  return { change, state, task, create };
}

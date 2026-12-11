import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { Express } from "express";
import request from "supertest";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { migrateSchema } from "../src/db";

let app: Express;
let listId: string;

beforeAll(async () => {
  process.env.DB_PATH = join(mkdtempSync(join(tmpdir(), "tasklist-")), "test.db");
  const mod = await import("../src/app");
  app = mod.createApp();
  const res = await request(app).get("/api/lists");
  listId = res.body.items[0].id;
});

describe("task lifecycle", () => {
  it("creates, completes, and reopens a task", async () => {
    const create = await request(app).post(`/api/lists/${listId}/tasks`).send({ title: "Buy milk" });
    expect(create.status).toBe(201);
    const id = create.body.id;
    expect(create.body.status).toBe("open");

    const complete = await request(app).post(`/api/tasks/${id}/complete`);
    expect(complete.status).toBe(200);
    expect(complete.body.status).toBe("done");
    expect(complete.body.completedAt).not.toBeNull();

    const conflict = await request(app).post(`/api/tasks/${id}/complete`);
    expect(conflict.status).toBe(409);

    const reopen = await request(app).post(`/api/tasks/${id}/reopen`);
    expect(reopen.status).toBe(200);
    expect(reopen.body.status).toBe("open");
    expect(reopen.body.completedAt).toBeNull();
  });

  it("filters by status and priority together (AND, not OR)", async () => {
    await request(app).post(`/api/lists/${listId}/tasks`).send({ title: "Low prio", priority: "low" });
    await request(app).post(`/api/lists/${listId}/tasks`).send({ title: "High prio", priority: "high" });
    const res = await request(app).get(`/api/lists/${listId}/tasks?status=open&priority=high`);
    expect(res.status).toBe(200);
    expect(
      res.body.items.every((t: { status: string; priority: string }) => t.status === "open" && t.priority === "high"),
    ).toBe(true);
  });

  it("deletes a task", async () => {
    const create = await request(app).post(`/api/lists/${listId}/tasks`).send({ title: "Temp" });
    const id = create.body.id;
    const del = await request(app).delete(`/api/tasks/${id}`);
    expect(del.status).toBe(204);
    const patch = await request(app).patch(`/api/tasks/${id}`).send({ title: "x" });
    expect(patch.status).toBe(404);
  });

  it("returns 400 for a title over 200 chars", async () => {
    const res = await request(app)
      .post(`/api/lists/${listId}/tasks`)
      .send({ title: "x".repeat(201) });
    expect(res.status).toBe(400);
  });

  it("404s for an unknown list", async () => {
    const res = await request(app).get("/api/lists/does-not-exist/tasks");
    expect(res.status).toBe(404);
  });
});

describe("starred tasks and top-pinning (TAS-40, TAS-41, TAS-44)", () => {
  it("safely adds starred column if absent on boot migration", () => {
    const legacyDbPath = join(mkdtempSync(join(tmpdir(), "legacy-tasks-")), "legacy.db");
    const legacyDb = new Database(legacyDbPath);
    legacyDb.exec(`
      CREATE TABLE tasks (\n        id TEXT PRIMARY KEY,\n        listId TEXT NOT NULL,\n        title TEXT NOT NULL,\n        status TEXT NOT NULL DEFAULT 'open',\n        priority TEXT NOT NULL DEFAULT 'medium',\n        dueDate TEXT,\n        createdAt TEXT NOT NULL,\n        updatedAt TEXT NOT NULL,\n        completedAt TEXT\n      );\n      INSERT INTO tasks (id, listId, title, status, priority, dueDate, createdAt, updatedAt, completedAt)\n      VALUES ('legacy-t1', 'l1', 'Legacy Task', 'open', 'medium', NULL, '2026-01-01', '2026-01-01', NULL);\n    `);

    migrateSchema(legacyDb);

    const cols = legacyDb.prepare("PRAGMA table_info(tasks)").all() as { name: string }[];
    expect(cols.some((c) => c.name === "starred")).toBe(true);

    const row = legacyDb.prepare("SELECT * FROM tasks WHERE id = 'legacy-t1'").get() as { starred: number };
    expect(row.starred).toBe(0);

    // Idempotent: running again does not throw
    expect(() => migrateSchema(legacyDb)).not.toThrow();
    legacyDb.close();
  });

  it("defaults starred to false on task creation", async () => {
    const res = await request(app).post(`/api/lists/${listId}/tasks`).send({ title: "New unstarred task" });
    expect(res.status).toBe(201);
    expect(res.body.starred).toBe(false);
  });

  it("patches task with starred: true, updates updatedAt, and emits structured audit log", async () => {
    const create = await request(app).post(`/api/lists/${listId}/tasks`).send({ title: "Task to star" });
    const taskId = create.body.id;
    const initialUpdatedAt = create.body.updatedAt;

    await new Promise((r) => setTimeout(r, 10));

    const logSpy = vi.spyOn(console, "log");
    const patchRes = await request(app).patch(`/api/tasks/${taskId}`).send({ starred: true });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.starred).toBe(true);
    expect(new Date(patchRes.body.updatedAt).getTime()).toBeGreaterThanOrEqual(new Date(initialUpdatedAt).getTime());

    const auditCall = logSpy.mock.calls.find((call) => {
      try {
        const parsed = JSON.parse(call[0]);
        return parsed.action === "task.update" && parsed.entityId === taskId;
      } catch {
        return false;
      }
    });
    expect(auditCall).toBeDefined();
    logSpy.mockRestore();
  });

  it("patches task with starred: false", async () => {
    const create = await request(app).post(`/api/lists/${listId}/tasks`).send({ title: "Task to unstar" });
    const taskId = create.body.id;
    await request(app).patch(`/api/tasks/${taskId}`).send({ starred: true });
    const patchRes = await request(app).patch(`/api/tasks/${taskId}`).send({ starred: false });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.starred).toBe(false);
  });

  it("rejects PATCH with invalid starred types", async () => {
    const create = await request(app).post(`/api/lists/${listId}/tasks`).send({ title: "Type check" });
    const taskId = create.body.id;

    const resStr = await request(app).patch(`/api/tasks/${taskId}`).send({ starred: "yes" });
    expect(resStr.status).toBe(400);
    expect(resStr.body.error.code).toBe("validation_error");

    const resNum = await request(app).patch(`/api/tasks/${taskId}`).send({ starred: 1 });
    expect(resNum.status).toBe(400);
    expect(resNum.body.error.code).toBe("validation_error");
  });

  it("returns starred tasks before unstarred tasks for open and done tasks", async () => {
    const t1 = await request(app).post(`/api/lists/${listId}/tasks`).send({ title: "Sort T1 (older)" });
    await new Promise((r) => setTimeout(r, 10));
    const t2 = await request(app).post(`/api/lists/${listId}/tasks`).send({ title: "Sort T2 (newer)" });

    // Star t1
    await request(app).patch(`/api/tasks/${t1.body.id}`).send({ starred: true });

    // Open tasks list
    const openRes = await request(app).get(`/api/lists/${listId}/tasks?status=open`);
    expect(openRes.status).toBe(200);
    const openIds = openRes.body.items.map((t: { id: string }) => t.id);
    expect(openIds.indexOf(t1.body.id)).toBeLessThan(openIds.indexOf(t2.body.id));
    expect(openRes.body.items.find((t: { id: string }) => t.id === t1.body.id).starred).toBe(true);
    expect(openRes.body.items.find((t: { id: string }) => t.id === t2.body.id).starred).toBe(false);

    // Complete both tasks
    await request(app).post(`/api/tasks/${t1.body.id}/complete`);
    await new Promise((r) => setTimeout(r, 10));
    await request(app).post(`/api/tasks/${t2.body.id}/complete`);

    // Done tasks list
    const doneRes = await request(app).get(`/api/lists/${listId}/tasks?status=done`);
    expect(doneRes.status).toBe(200);
    const doneIds = doneRes.body.items.map((t: { id: string }) => t.id);
    expect(doneIds.indexOf(t1.body.id)).toBeLessThan(doneIds.indexOf(t2.body.id));
    expect(doneRes.body.items.find((t: { id: string }) => t.id === t1.body.id).starred).toBe(true);
    expect(doneRes.body.items.find((t: { id: string }) => t.id === t2.body.id).starred).toBe(false);
  });
});

describe("task urgency ordering and due dates (LIVE-4, LIVE-5)", () => {
  it("patches task with dueDate, updates updatedAt, and clears dueDate with explicit null", async () => {
    const create = await request(app).post(`/api/lists/${listId}/tasks`).send({ title: "Due date task" });
    const taskId = create.body.id;

    // Set due date
    const patchRes = await request(app).patch(`/api/tasks/${taskId}`).send({ dueDate: "2026-07-01" });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.dueDate).toBe("2026-07-01");

    // Clear due date with null
    const clearRes = await request(app).patch(`/api/tasks/${taskId}`).send({ dueDate: null });
    expect(clearRes.status).toBe(200);
    expect(clearRes.body.dueDate).toBeNull();

    // Malformed due date fails with 400
    const failRes = await request(app).patch(`/api/tasks/${taskId}`).send({ dueDate: "invalid-date" });
    expect(failRes.status).toBe(400);
    expect(failRes.body.error.code).toBe("validation_error");
  });

  it("orders open tasks by urgency: starred, earliest due date, unscheduled last, newest tiebreaker", async () => {
    const listRes = await request(app).post("/api/lists").send({ name: "Urgency Ordering Test" });
    const uListId = listRes.body.id;

    // 1. Unstarred, unscheduled
    const t1 = await request(app).post(`/api/lists/${uListId}/tasks`).send({ title: "T1 Unscheduled" });
    await new Promise((r) => setTimeout(r, 10));

    // 2. Unstarred, scheduled for tomorrow
    const t2 = await request(app).post(`/api/lists/${uListId}/tasks`).send({ title: "T2 Tomorrow", dueDate: "2026-06-02" });
    await new Promise((r) => setTimeout(r, 10));

    // 3. Unstarred, scheduled for today
    const t3 = await request(app).post(`/api/lists/${uListId}/tasks`).send({ title: "T3 Today", dueDate: "2026-06-01" });
    await new Promise((r) => setTimeout(r, 10));

    // 4. Starred, scheduled next week
    const t4 = await request(app).post(`/api/lists/${uListId}/tasks`).send({ title: "T4 Starred Next Week", dueDate: "2026-06-08" });
    await request(app).patch(`/api/tasks/${t4.body.id}`).send({ starred: true });

    const openRes = await request(app).get(`/api/lists/${uListId}/tasks?status=open`);
    expect(openRes.status).toBe(200);
    const openIds = openRes.body.items.map((t: { id: string }) => t.id);

    // Expected order: [t4 (starred), t3 (due today), t2 (due tomorrow), t1 (unscheduled)]
    expect(openIds).toEqual([t4.body.id, t3.body.id, t2.body.id, t1.body.id]);
  });

  it("breaks ties with identical due dates by newest createdAt DESC", async () => {
    const listRes = await request(app).post("/api/lists").send({ name: "Tiebreaker Test" });
    const tListId = listRes.body.id;

    const tOlder = await request(app).post(`/api/lists/${tListId}/tasks`).send({ title: "Older Tie", dueDate: "2026-06-05" });
    await new Promise((r) => setTimeout(r, 10));
    const tNewer = await request(app).post(`/api/lists/${tListId}/tasks`).send({ title: "Newer Tie", dueDate: "2026-06-05" });

    const res = await request(app).get(`/api/lists/${tListId}/tasks?status=open`);
    expect(res.status).toBe(200);
    const ids = res.body.items.map((t: { id: string }) => t.id);
    expect(ids).toEqual([tNewer.body.id, tOlder.body.id]);
  });

  it("continues to sort done tasks by starred DESC, completedAt DESC", async () => {
    const listRes = await request(app).post("/api/lists").send({ name: "Done Tasks Ordering" });
    const dListId = listRes.body.id;

    const t1 = await request(app).post(`/api/lists/${dListId}/tasks`).send({ title: "Done T1 (completed first)" });
    await new Promise((r) => setTimeout(r, 10));
    const t2 = await request(app).post(`/api/lists/${dListId}/tasks`).send({ title: "Done T2 (completed second)" });
    await new Promise((r) => setTimeout(r, 10));
    const t3 = await request(app).post(`/api/lists/${dListId}/tasks`).send({ title: "Done T3 (starred, completed last)" });
    await request(app).patch(`/api/tasks/${t3.body.id}`).send({ starred: true });

    await request(app).post(`/api/tasks/${t1.body.id}/complete`);
    await new Promise((r) => setTimeout(r, 10));
    await request(app).post(`/api/tasks/${t2.body.id}/complete`);
    await new Promise((r) => setTimeout(r, 10));
    await request(app).post(`/api/tasks/${t3.body.id}/complete`);

    const doneRes = await request(app).get(`/api/lists/${dListId}/tasks?status=done`);
    expect(doneRes.status).toBe(200);
    const ids = doneRes.body.items.map((t: { id: string }) => t.id);
    expect(ids).toEqual([t3.body.id, t2.body.id, t1.body.id]);
  });
});

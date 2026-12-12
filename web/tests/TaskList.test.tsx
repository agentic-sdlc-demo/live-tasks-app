import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Task } from "../src/api/client";
import { TaskList, compareOpenTasks } from "../src/components/TaskList";

const baseTask: Task = {
  id: "1",
  listId: "l1",
  title: "Buy milk",
  status: "open",
  priority: "medium",
  dueDate: null,
  starred: false,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  completedAt: null,
};

describe("TaskList", () => {
  it("shows the empty state when there are no tasks", () => {
    render(<TaskList tasks={[]} onToggle={vi.fn()} onUpdate={vi.fn()} onDelete={vi.fn()} />);
    expect(screen.getByText(/No tasks yet/)).toBeInTheDocument();
  });

  it("groups tasks into Open and Done sections", () => {
    const tasks: Task[] = [baseTask, { ...baseTask, id: "2", title: "Done thing", status: "done" }];
    render(<TaskList tasks={tasks} onToggle={vi.fn()} onUpdate={vi.fn()} onDelete={vi.fn()} />);
    expect(screen.getByText("Open (1)")).toBeInTheDocument();
    expect(screen.getByText("Done (1)")).toBeInTheDocument();
  });

  it("does not render a Done section when nothing is done", () => {
    render(<TaskList tasks={[baseTask]} onToggle={vi.fn()} onUpdate={vi.fn()} onDelete={vi.fn()} />);
    expect(screen.queryByText(/^Done/)).not.toBeInTheDocument();
  });

  it("renders starred open tasks above unstarred open tasks", () => {
    const unstarred: Task = {
      ...baseTask,
      id: "u1",
      title: "Unstarred Open Task",
      starred: false,
      createdAt: "2026-01-02T00:00:00.000Z",
    };
    const starred: Task = {
      ...baseTask,
      id: "s1",
      title: "Starred Open Task",
      starred: true,
      createdAt: "2026-01-01T00:00:00.000Z",
    };
    render(<TaskList tasks={[unstarred, starred]} onToggle={vi.fn()} onUpdate={vi.fn()} onDelete={vi.fn()} />);
    const listItems = screen.getByRole("heading", { name: /^Open/ }).parentElement!.querySelectorAll("li");
    expect(listItems[0]).toHaveTextContent("Starred Open Task");
    expect(listItems[1]).toHaveTextContent("Unstarred Open Task");
  });

  it("renders starred done tasks above unstarred done tasks", () => {
    const unstarred: Task = {
      ...baseTask,
      id: "du1",
      title: "Unstarred Done Task",
      status: "done",
      starred: false,
      completedAt: "2026-01-02T00:00:00.000Z",
    };
    const starred: Task = {
      ...baseTask,
      id: "ds1",
      title: "Starred Done Task",
      status: "done",
      starred: true,
      completedAt: "2026-01-01T00:00:00.000Z",
    };
    render(<TaskList tasks={[unstarred, starred]} onToggle={vi.fn()} onUpdate={vi.fn()} onDelete={vi.fn()} />);
    const details = screen.getByText(/^Done/).closest("details");
    const listItems = details!.querySelectorAll("li");
    expect(listItems[0]).toHaveTextContent("Starred Done Task");
    expect(listItems[1]).toHaveTextContent("Unstarred Done Task");
  });

  describe("compareOpenTasks and urgency ordering (LIVE-6)", () => {
    it("compares tasks by starred DESC, dueDate ASC (nulls last), createdAt DESC", () => {
      const unscheduled: Task = { ...baseTask, id: "1", title: "Unscheduled", dueDate: null, createdAt: "2026-01-01" };
      const dueTomorrow: Task = { ...baseTask, id: "2", title: "Due Tomorrow", dueDate: "2026-05-12", createdAt: "2026-01-01" };
      const dueToday: Task = { ...baseTask, id: "3", title: "Due Today", dueDate: "2026-05-11", createdAt: "2026-01-01" };
      const starredLater: Task = { ...baseTask, id: "4", title: "Starred Later", starred: true, dueDate: "2026-05-20", createdAt: "2026-01-01" };

      const sorted = [unscheduled, dueTomorrow, dueToday, starredLater].sort(compareOpenTasks);
      expect(sorted.map((t) => t.id)).toEqual(["4", "3", "2", "1"]);
    });

    it("breaks ties for equal due dates by createdAt descending", () => {
      const older: Task = { ...baseTask, id: "old", title: "Older", dueDate: "2026-05-15", createdAt: "2026-01-01T00:00:00.000Z" };
      const newer: Task = { ...baseTask, id: "new", title: "Newer", dueDate: "2026-05-15", createdAt: "2026-01-02T00:00:00.000Z" };

      const sorted = [older, newer].sort(compareOpenTasks);
      expect(sorted.map((t) => t.id)).toEqual(["new", "old"]);
    });

    it("renders open tasks ordered by urgency in DOM", () => {
      const unscheduled: Task = { ...baseTask, id: "1", title: "Task Unscheduled", dueDate: null };
      const urgent: Task = { ...baseTask, id: "2", title: "Task Urgent", dueDate: "2026-05-01" };
      const later: Task = { ...baseTask, id: "3", title: "Task Later", dueDate: "2026-05-10" };
      const starred: Task = { ...baseTask, id: "4", title: "Task Starred", starred: true, dueDate: "2026-06-01" };

      render(<TaskList tasks={[unscheduled, later, urgent, starred]} onToggle={vi.fn()} onUpdate={vi.fn()} onDelete={vi.fn()} />);
      const listItems = screen.getByRole("heading", { name: /^Open/ }).parentElement!.querySelectorAll("li");
      expect(listItems[0]).toHaveTextContent("Task Starred");
      expect(listItems[1]).toHaveTextContent("Task Urgent");
      expect(listItems[2]).toHaveTextContent("Task Later");
      expect(listItems[3]).toHaveTextContent("Task Unscheduled");
    });
  });
});

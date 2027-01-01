import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Task } from "../src/api/client";
import { compareOpenTasks, TaskList } from "../src/components/TaskList";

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

  it("renders open tasks in urgency order: starred, earliest due date, unscheduled last, newest tiebreaker", () => {
    const unscheduledOlder: Task = {
      ...baseTask,
      id: "t1",
      title: "Unscheduled Older",
      dueDate: null,
      createdAt: "2026-03-01T00:00:00.000Z",
    };
    const unscheduledNewer: Task = {
      ...baseTask,
      id: "t2",
      title: "Unscheduled Newer",
      dueDate: null,
      createdAt: "2026-03-05T00:00:00.000Z",
    };
    const dueLater: Task = {
      ...baseTask,
      id: "t3",
      title: "Due Later",
      dueDate: "2026-05-20",
      createdAt: "2026-03-04T00:00:00.000Z",
    };
    const dueSoonOlder: Task = {
      ...baseTask,
      id: "t4",
      title: "Due Soon Older",
      dueDate: "2026-05-10",
      createdAt: "2026-03-02T00:00:00.000Z",
    };
    const dueSoonNewer: Task = {
      ...baseTask,
      id: "t5",
      title: "Due Soon Newer",
      dueDate: "2026-05-10",
      createdAt: "2026-03-06T00:00:00.000Z",
    };
    const starredLater: Task = {
      ...baseTask,
      id: "t6",
      title: "Starred Later",
      starred: true,
      dueDate: "2026-06-01",
      createdAt: "2026-03-01T00:00:00.000Z",
    };

    const tasks = [unscheduledOlder, dueLater, unscheduledNewer, dueSoonOlder, starredLater, dueSoonNewer];
    render(<TaskList tasks={tasks} onToggle={vi.fn()} onUpdate={vi.fn()} onDelete={vi.fn()} />);

    const listItems = Array.from(
      screen.getByRole("heading", { name: /^Open/ }).parentElement!.querySelectorAll("li"),
    );
    expect(listItems.map((li) => li.querySelector(".task-title")?.textContent)).toEqual([
      "Starred Later",
      "Due Soon Newer",
      "Due Soon Older",
      "Due Later",
      "Unscheduled Newer",
      "Unscheduled Older",
    ]);
  });

  it("compareOpenTasks sorts starred tasks by due date before unscheduled starred tasks", () => {
    const starredScheduled: Task = { ...baseTask, id: "s1", starred: true, dueDate: "2026-05-10" };
    const starredUnscheduled: Task = { ...baseTask, id: "s2", starred: true, dueDate: null };
    expect(compareOpenTasks(starredScheduled, starredUnscheduled)).toBeLessThan(0);
    expect(compareOpenTasks(starredUnscheduled, starredScheduled)).toBeGreaterThan(0);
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
});

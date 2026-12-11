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

  it("sorts open tasks by urgency: starred first, earliest due date, unscheduled last, newest tiebreaker", () => {
    const tUnscheduled: Task = {
      ...baseTask,
      id: "t1",
      title: "Unscheduled",
      starred: false,
      dueDate: null,
      createdAt: "2026-01-01T00:00:00.000Z",
    };
    const tTomorrow: Task = {
      ...baseTask,
      id: "t2",
      title: "Due Tomorrow",
      starred: false,
      dueDate: "2026-05-12",
      createdAt: "2026-01-01T00:00:00.000Z",
    };
    const tToday: Task = {
      ...baseTask,
      id: "t3",
      title: "Due Today",
      starred: false,
      dueDate: "2026-05-11",
      createdAt: "2026-01-01T00:00:00.000Z",
    };
    const tStarredLater: Task = {
      ...baseTask,
      id: "t4",
      title: "Starred Later",
      starred: true,
      dueDate: "2026-05-20",
      createdAt: "2026-01-01T00:00:00.000Z",
    };
    const tTieNewer: Task = {
      ...baseTask,
      id: "t5",
      title: "Due Today Newer",
      starred: false,
      dueDate: "2026-05-11",
      createdAt: "2026-01-02T00:00:00.000Z",
    };

    render(
      <TaskList
        tasks={[tUnscheduled, tTomorrow, tToday, tStarredLater, tTieNewer]}
        onToggle={vi.fn()}
        onUpdate={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    const listItems = screen.getByRole("heading", { name: /^Open/ }).parentElement!.querySelectorAll("li");
    expect(listItems[0]).toHaveTextContent("Starred Later");
    expect(listItems[1]).toHaveTextContent("Due Today Newer");
    expect(listItems[2]).toHaveTextContent("Due Today");
    expect(listItems[3]).toHaveTextContent("Due Tomorrow");
    expect(listItems[4]).toHaveTextContent("Unscheduled");
  });

  it("exports compareOpenTasks matching urgency sorting rules", () => {
    const tStarred: Task = { ...baseTask, id: "s", starred: true, dueDate: "2026-10-01" };
    const tUnstarred: Task = { ...baseTask, id: "u", starred: false, dueDate: "2026-01-01" };
    expect(compareOpenTasks(tStarred, tUnstarred)).toBeLessThan(0);
    expect(compareOpenTasks(tUnstarred, tStarred)).toBeGreaterThan(0);

    const tEarly: Task = { ...baseTask, id: "e", starred: false, dueDate: "2026-02-01" };
    const tLate: Task = { ...baseTask, id: "l", starred: false, dueDate: "2026-03-01" };
    const tNull: Task = { ...baseTask, id: "n", starred: false, dueDate: null };
    expect(compareOpenTasks(tEarly, tLate)).toBeLessThan(0);
    expect(compareOpenTasks(tEarly, tNull)).toBeLessThan(0);
    expect(compareOpenTasks(tNull, tEarly)).toBeGreaterThan(0);

    const tNew: Task = { ...baseTask, id: "n", starred: false, dueDate: null, createdAt: "2026-02-01" };
    const tOld: Task = { ...baseTask, id: "o", starred: false, dueDate: null, createdAt: "2026-01-01" };
    expect(compareOpenTasks(tNew, tOld)).toBeLessThan(0);
    expect(compareOpenTasks(tOld, tNew)).toBeGreaterThan(0);
  });
});

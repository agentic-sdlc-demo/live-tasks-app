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

  it("renders open tasks in urgency order: starred first, earliest due date next, unscheduled last", () => {
    const unscheduledNewer: Task = {
      ...baseTask,
      id: "t-unscheduled-new",
      title: "Unscheduled Newer",
      dueDate: null,
      starred: false,
      createdAt: "2026-04-05T00:00:00.000Z",
    };
    const unscheduledOlder: Task = {
      ...baseTask,
      id: "t-unscheduled-old",
      title: "Unscheduled Older",
      dueDate: null,
      starred: false,
      createdAt: "2026-04-01T00:00:00.000Z",
    };
    const dueLater: Task = {
      ...baseTask,
      id: "t-later",
      title: "Due Later",
      dueDate: "2026-05-10",
      starred: false,
      createdAt: "2026-04-03T00:00:00.000Z",
    };
    const dueSoonerOlder: Task = {
      ...baseTask,
      id: "t-sooner-old",
      title: "Due Sooner Older",
      dueDate: "2026-05-01",
      starred: false,
      createdAt: "2026-04-01T00:00:00.000Z",
    };
    const dueSoonerNewer: Task = {
      ...baseTask,
      id: "t-sooner-new",
      title: "Due Sooner Newer",
      dueDate: "2026-05-01",
      starred: false,
      createdAt: "2026-04-02T00:00:00.000Z",
    };
    const starredLater: Task = {
      ...baseTask,
      id: "t-starred",
      title: "Starred Later",
      dueDate: "2026-06-01",
      starred: true,
      createdAt: "2026-03-01T00:00:00.000Z",
    };

    render(
      <TaskList
        tasks={[unscheduledOlder, dueLater, unscheduledNewer, dueSoonerOlder, starredLater, dueSoonerNewer]}
        onToggle={vi.fn()}
        onUpdate={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    const listItems = Array.from(
      screen.getByRole("heading", { name: /^Open/ }).parentElement!.querySelectorAll("li"),
    );
    expect(listItems.map((li) => li.querySelector(".task-title")?.textContent)).toEqual([
      "Starred Later",
      "Due Sooner Newer",
      "Due Sooner Older",
      "Due Later",
      "Unscheduled Newer",
      "Unscheduled Older",
    ]);
  });

  it("compareOpenTasks sorts starred tasks by dueDate ASC before createdAt DESC", () => {
    const starredSooner: Task = { ...baseTask, id: "s1", starred: true, dueDate: "2026-05-01" };
    const starredUnscheduled: Task = { ...baseTask, id: "s2", starred: true, dueDate: null };
    expect(compareOpenTasks(starredSooner, starredUnscheduled)).toBeLessThan(0);
    expect(compareOpenTasks(starredUnscheduled, starredSooner)).toBeGreaterThan(0);
  });
});

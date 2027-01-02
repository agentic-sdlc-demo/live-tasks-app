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

  it("renders open tasks in urgency order: starred, earliest due date, unscheduled last, newest tiebreaker", () => {
    const unscheduledOld: Task = {
      ...baseTask,
      id: "t-unsched-old",
      title: "Unscheduled Older",
      dueDate: null,
      createdAt: "2026-01-01T00:00:00.000Z",
    };
    const unscheduledNew: Task = {
      ...baseTask,
      id: "t-unsched-new",
      title: "Unscheduled Newer",
      dueDate: null,
      createdAt: "2026-01-05T00:00:00.000Z",
    };
    const dueLater: Task = {
      ...baseTask,
      id: "t-later",
      title: "Due Later",
      dueDate: "2026-06-10",
      createdAt: "2026-01-04T00:00:00.000Z",
    };
    const dueEarlierOlder: Task = {
      ...baseTask,
      id: "t-early-old",
      title: "Due Earlier Older",
      dueDate: "2026-06-01",
      createdAt: "2026-01-01T00:00:00.000Z",
    };
    const dueEarlierNewer: Task = {
      ...baseTask,
      id: "t-early-new",
      title: "Due Earlier Newer",
      dueDate: "2026-06-01",
      createdAt: "2026-01-03T00:00:00.000Z",
    };
    const starredLater: Task = {
      ...baseTask,
      id: "t-starred",
      title: "Starred Next Month",
      starred: true,
      dueDate: "2026-07-01",
      createdAt: "2026-01-01T00:00:00.000Z",
    };

    render(
      <TaskList
        tasks={[unscheduledOld, dueLater, unscheduledNew, dueEarlierOlder, starredLater, dueEarlierNewer]}
        onToggle={vi.fn()}
        onUpdate={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    const listItems = screen.getByRole("heading", { name: /^Open/ }).parentElement!.querySelectorAll("li");
    const titles = Array.from(listItems).map((li) => li.querySelector(".task-title")?.textContent);
    expect(titles).toEqual([
      "Starred Next Month",
      "Due Earlier Newer",
      "Due Earlier Older",
      "Due Later",
      "Unscheduled Newer",
      "Unscheduled Older",
    ]);
  });

  it("compareOpenTasks places scheduled tasks before unscheduled tasks", () => {
    const scheduled: Task = { ...baseTask, id: "s", dueDate: "2026-06-01" };
    const unscheduled: Task = { ...baseTask, id: "u", dueDate: null };
    expect(compareOpenTasks(scheduled, unscheduled)).toBeLessThan(0);
    expect(compareOpenTasks(unscheduled, scheduled)).toBeGreaterThan(0);
  });
});

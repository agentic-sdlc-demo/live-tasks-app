import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Task } from "../src/api/client";
import { TaskRow } from "../src/components/TaskRow";

const baseTask: Task = {
  id: "t1",
  listId: "l1",
  title: "Write tests",
  status: "open",
  priority: "high",
  dueDate: null,
  starred: false,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  completedAt: null,
};

describe("TaskRow", () => {
  it("renders outline star with accessible attributes when unstarred", () => {
    render(<TaskRow task={baseTask} onToggle={vi.fn()} onUpdate={vi.fn()} onDelete={vi.fn()} />);
    const btn = screen.getByRole("button", { name: "Star Write tests" });
    expect(btn).toBeInTheDocument();
    expect(btn).toHaveAttribute("aria-pressed", "false");
    expect(btn.className).not.toContain("starred");
    const svg = btn.querySelector("svg");
    expect(svg).toHaveAttribute("fill", "none");
  });

  it("renders filled star with accessible attributes when starred", () => {
    const starredTask: Task = { ...baseTask, starred: true };
    render(<TaskRow task={starredTask} onToggle={vi.fn()} onUpdate={vi.fn()} onDelete={vi.fn()} />);
    const btn = screen.getByRole("button", { name: "Unstar Write tests" });
    expect(btn).toBeInTheDocument();
    expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(btn.className).toContain("starred");
    const svg = btn.querySelector("svg");
    expect(svg).toHaveAttribute("fill", "currentColor");
  });

  it("clicking star button calls onUpdate without expanding row", () => {
    const onUpdate = vi.fn();
    render(<TaskRow task={baseTask} onToggle={vi.fn()} onUpdate={onUpdate} onDelete={vi.fn()} />);
    const btn = screen.getByRole("button", { name: "Star Write tests" });
    fireEvent.click(btn);
    expect(onUpdate).toHaveBeenCalledWith("t1", { starred: true });
    expect(screen.queryByLabelText("Priority")).not.toBeInTheDocument();
  });

  it("clicking star button on starred task toggles to false", () => {
    const onUpdate = vi.fn();
    const starredTask: Task = { ...baseTask, starred: true };
    render(<TaskRow task={starredTask} onToggle={vi.fn()} onUpdate={onUpdate} onDelete={vi.fn()} />);
    const btn = screen.getByRole("button", { name: "Unstar Write tests" });
    fireEvent.click(btn);
    expect(onUpdate).toHaveBeenCalledWith("t1", { starred: false });
    expect(screen.queryByLabelText("Priority")).not.toBeInTheDocument();
  });

  it("keyboard activation (Enter / Space) triggers onUpdate", () => {
    const onUpdate = vi.fn();
    render(<TaskRow task={baseTask} onToggle={vi.fn()} onUpdate={onUpdate} onDelete={vi.fn()} />);
    const btn = screen.getByRole("button", { name: "Star Write tests" });
    fireEvent.keyDown(btn, { key: "Enter" });
    expect(onUpdate).toHaveBeenCalledWith("t1", { starred: true });

    onUpdate.mockClear();
    fireEvent.keyDown(btn, { key: " " });
    expect(onUpdate).toHaveBeenCalledWith("t1", { starred: true });
  });

  it("renders overdue badge styling for past due dates on open tasks", () => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, "0")}-${String(yesterday.getDate()).padStart(2, "0")}`;

    const overdueTask: Task = { ...baseTask, dueDate: yesterdayStr };
    render(<TaskRow task={overdueTask} onToggle={vi.fn()} onUpdate={vi.fn()} onDelete={vi.fn()} />);
    const badge = screen.getByText(yesterdayStr);
    expect(badge.className).toBe("due-badge overdue");
  });

  it("renders today badge styling for today's due date on open tasks", () => {
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

    const todayTask: Task = { ...baseTask, dueDate: todayStr };
    render(<TaskRow task={todayTask} onToggle={vi.fn()} onUpdate={vi.fn()} onDelete={vi.fn()} />);
    const badge = screen.getByText(todayStr);
    expect(badge.className).toBe("due-badge today");
  });

  it("suppresses overdue styling on done tasks", () => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, "0")}-${String(yesterday.getDate()).padStart(2, "0")}`;

    const doneTask: Task = { ...baseTask, status: "done", dueDate: yesterdayStr };
    render(<TaskRow task={doneTask} onToggle={vi.fn()} onUpdate={vi.fn()} onDelete={vi.fn()} />);
    const badge = screen.getByText(yesterdayStr);
    expect(badge.className).toBe("due-badge");
  });

  it("expanding task details and updating date calls onUpdate with date string", () => {
    const onUpdate = vi.fn();
    render(<TaskRow task={baseTask} onToggle={vi.fn()} onUpdate={onUpdate} onDelete={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Write tests" }));

    const dateInput = screen.getByLabelText("Due date");
    fireEvent.change(dateInput, { target: { value: "2026-06-15" } });
    expect(onUpdate).toHaveBeenCalledWith("t1", { dueDate: "2026-06-15" });
  });

  it("clearing date input in task details calls onUpdate with null", () => {
    const onUpdate = vi.fn();
    const taskWithDate: Task = { ...baseTask, dueDate: "2026-06-15" };
    render(<TaskRow task={taskWithDate} onToggle={vi.fn()} onUpdate={onUpdate} onDelete={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Write tests" }));

    const dateInput = screen.getByLabelText("Due date");
    fireEvent.change(dateInput, { target: { value: "" } });
    expect(onUpdate).toHaveBeenCalledWith("t1", { dueDate: null });
  });
});

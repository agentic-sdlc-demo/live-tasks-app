import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Task } from "../src/api/client";
import { getLocalTodayDate, TaskRow } from "../src/components/TaskRow";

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

function formatLocalDateOffset(offsetDays: number): string {
  const now = new Date();
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offsetDays);
  const year = target.getFullYear();
  const month = String(target.getMonth() + 1).padStart(2, "0");
  const day = String(target.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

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

  it("computes local today date in YYYY-MM-DD format", () => {
    expect(getLocalTodayDate()).toBe(formatLocalDateOffset(0));
  });

  it("renders overdue badge class for an open task with a past local due date", () => {
    const yesterday = formatLocalDateOffset(-1);
    const overdueTask: Task = { ...baseTask, dueDate: yesterday };
    render(<TaskRow task={overdueTask} onToggle={vi.fn()} onUpdate={vi.fn()} onDelete={vi.fn()} />);
    const badge = screen.getByText(yesterday);
    expect(badge.className).toBe("due-badge overdue");
  });

  it("renders today badge class for an open task due today (local date)", () => {
    const today = formatLocalDateOffset(0);
    const todayTask: Task = { ...baseTask, dueDate: today };
    render(<TaskRow task={todayTask} onToggle={vi.fn()} onUpdate={vi.fn()} onDelete={vi.fn()} />);
    const badge = screen.getByText(today);
    expect(badge.className).toBe("due-badge today");
  });

  it("renders default due-badge class for an open task with a future due date", () => {
    const tomorrow = formatLocalDateOffset(1);
    const futureTask: Task = { ...baseTask, dueDate: tomorrow };
    render(<TaskRow task={futureTask} onToggle={vi.fn()} onUpdate={vi.fn()} onDelete={vi.fn()} />);
    const badge = screen.getByText(tomorrow);
    expect(badge.className).toBe("due-badge");
  });

  it("suppresses overdue styling on completed tasks with past due dates", () => {
    const yesterday = formatLocalDateOffset(-1);
    const doneTask: Task = { ...baseTask, status: "done", dueDate: yesterday };
    render(<TaskRow task={doneTask} onToggle={vi.fn()} onUpdate={vi.fn()} onDelete={vi.fn()} />);
    const badge = screen.getByText(yesterday);
    expect(badge.className).toBe("due-badge");
  });

  it("updates and clears dueDate sending explicit null from task details", () => {
    const onUpdate = vi.fn();
    const scheduledTask: Task = { ...baseTask, dueDate: "2026-06-10" };
    render(<TaskRow task={scheduledTask} onToggle={vi.fn()} onUpdate={onUpdate} onDelete={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: "Write tests" }));
    const dateInput = screen.getByLabelText("Due date") as HTMLInputElement;
    expect(dateInput.value).toBe("2026-06-10");

    fireEvent.change(dateInput, { target: { value: "2026-06-20" } });
    expect(onUpdate).toHaveBeenCalledWith("t1", { dueDate: "2026-06-20" });

    onUpdate.mockClear();
    fireEvent.change(dateInput, { target: { value: "" } });
    expect(onUpdate).toHaveBeenCalledWith("t1", { dueDate: null });
  });
});

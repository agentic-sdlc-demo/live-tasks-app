import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Task } from "../src/api/client";
import { TaskRow, getLocalTodayDate } from "../src/components/TaskRow";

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

function getLocalOffsetDate(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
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

  describe("due badge and date editing (LIVE-4, LIVE-6)", () => {
    it("renders overdue badge styling for past due dates on open tasks", () => {
      const yesterday = getLocalOffsetDate(-1);
      const task: Task = { ...baseTask, dueDate: yesterday };
      render(<TaskRow task={task} onToggle={vi.fn()} onUpdate={vi.fn()} onDelete={vi.fn()} />);
      const badge = screen.getByText(yesterday);
      expect(badge).toHaveClass("due-badge");
      expect(badge).toHaveClass("overdue");
    });

    it("renders today badge styling for today's due date on open tasks", () => {
      const today = getLocalTodayDate();
      const task: Task = { ...baseTask, dueDate: today };
      render(<TaskRow task={task} onToggle={vi.fn()} onUpdate={vi.fn()} onDelete={vi.fn()} />);
      const badge = screen.getByText(today);
      expect(badge).toHaveClass("due-badge");
      expect(badge).toHaveClass("today");
    });

    it("renders default due badge for future due dates on open tasks", () => {
      const tomorrow = getLocalOffsetDate(1);
      const task: Task = { ...baseTask, dueDate: tomorrow };
      render(<TaskRow task={task} onToggle={vi.fn()} onUpdate={vi.fn()} onDelete={vi.fn()} />);
      const badge = screen.getByText(tomorrow);
      expect(badge).toHaveClass("due-badge");
      expect(badge).not.toHaveClass("overdue");
      expect(badge).not.toHaveClass("today");
    });

    it("suppresses overdue styling when task status is done", () => {
      const yesterday = getLocalOffsetDate(-1);
      const task: Task = { ...baseTask, status: "done", dueDate: yesterday };
      render(<TaskRow task={task} onToggle={vi.fn()} onUpdate={vi.fn()} onDelete={vi.fn()} />);
      const badge = screen.getByText(yesterday);
      expect(badge).toHaveClass("due-badge");
      expect(badge).not.toHaveClass("overdue");
      expect(badge).not.toHaveClass("today");
    });

    it("expanding task details and changing date calls onUpdate with new date", () => {
      const onUpdate = vi.fn();
      render(<TaskRow task={baseTask} onToggle={vi.fn()} onUpdate={onUpdate} onDelete={vi.fn()} />);
      fireEvent.click(screen.getByRole("button", { name: "Write tests" }));
      const dateInput = screen.getByLabelText("Due date");
      fireEvent.change(dateInput, { target: { value: "2026-08-15" } });
      expect(onUpdate).toHaveBeenCalledWith("t1", { dueDate: "2026-08-15" });
    });

    it("clearing date input in task details calls onUpdate with null", () => {
      const onUpdate = vi.fn();
      const taskWithDate: Task = { ...baseTask, dueDate: "2026-08-15" };
      render(<TaskRow task={taskWithDate} onToggle={vi.fn()} onUpdate={onUpdate} onDelete={vi.fn()} />);
      fireEvent.click(screen.getByRole("button", { name: "Write tests" }));
      const dateInput = screen.getByLabelText("Due date");
      fireEvent.change(dateInput, { target: { value: "" } });
      expect(onUpdate).toHaveBeenCalledWith("t1", { dueDate: null });
    });
  });
});

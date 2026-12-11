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

  it("expands details and clearing date calls onUpdate with null", () => {
    const onUpdate = vi.fn();
    const taskWithDate: Task = { ...baseTask, dueDate: "2026-05-10" };
    render(<TaskRow task={taskWithDate} onToggle={vi.fn()} onUpdate={onUpdate} onDelete={vi.fn()} />);

    // Click title to expand
    fireEvent.click(screen.getByText("Write tests"));
    const dateInput = screen.getByLabelText("Due date");
    expect(dateInput).toBeInTheDocument();

    // Clear date
    fireEvent.change(dateInput, { target: { value: "" } });
    expect(onUpdate).toHaveBeenCalledWith("t1", { dueDate: null });
  });

  it("updating date input calls onUpdate with new date", () => {
    const onUpdate = vi.fn();
    render(<TaskRow task={baseTask} onToggle={vi.fn()} onUpdate={onUpdate} onDelete={vi.fn()} />);

    fireEvent.click(screen.getByText("Write tests"));
    const dateInput = screen.getByLabelText("Due date");
    fireEvent.change(dateInput, { target: { value: "2026-06-01" } });
    expect(onUpdate).toHaveBeenCalledWith("t1", { dueDate: "2026-06-01" });
  });

  it("renders overdue badge for open task with past due date", () => {
    const past = new Date();
    past.setDate(past.getDate() - 1);
    const yesterday = `${past.getFullYear()}-${String(past.getMonth() + 1).padStart(2, "0")}-${String(past.getDate()).padStart(2, "0")}`;

    const task: Task = { ...baseTask, dueDate: yesterday, status: "open" };
    render(<TaskRow task={task} onToggle={vi.fn()} onUpdate={vi.fn()} onDelete={vi.fn()} />);
    const badge = screen.getByText(yesterday);
    expect(badge).toHaveClass("due-badge");
    expect(badge).toHaveClass("overdue");
  });

  it("renders today badge for open task with today due date", () => {
    const today = getLocalTodayDate();
    const task: Task = { ...baseTask, dueDate: today, status: "open" };
    render(<TaskRow task={task} onToggle={vi.fn()} onUpdate={vi.fn()} onDelete={vi.fn()} />);
    const badge = screen.getByText(today);
    expect(badge).toHaveClass("due-badge");
    expect(badge).toHaveClass("today");
  });

  it("suppresses overdue styling for done tasks with past due date", () => {
    const past = new Date();
    past.setDate(past.getDate() - 1);
    const yesterday = `${past.getFullYear()}-${String(past.getMonth() + 1).padStart(2, "0")}-${String(past.getDate()).padStart(2, "0")}`;

    const task: Task = { ...baseTask, dueDate: yesterday, status: "done" };
    render(<TaskRow task={task} onToggle={vi.fn()} onUpdate={vi.fn()} onDelete={vi.fn()} />);
    const badge = screen.getByText(yesterday);
    expect(badge).toHaveClass("due-badge");
    expect(badge).not.toHaveClass("overdue");
    expect(badge).not.toHaveClass("today");
  });
});

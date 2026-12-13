import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AddTaskInput } from "../src/components/AddTaskInput";

describe("AddTaskInput", () => {
  it("calls onAdd with the trimmed title and null dueDate when submitted without date, and clears inputs", async () => {
    const onAdd = vi.fn().mockResolvedValue(undefined);
    render(<AddTaskInput onAdd={onAdd} />);
    const titleInput = screen.getByLabelText("New task title") as HTMLInputElement;
    fireEvent.change(titleInput, { target: { value: "  Buy milk  " } });
    await act(async () => {
      fireEvent.click(screen.getByText("Add task"));
    });
    expect(onAdd).toHaveBeenCalledWith("Buy milk", null);
    expect(titleInput.value).toBe("");
  });

  it("calls onAdd with title and dueDate when date is provided, and clears both fields", async () => {
    const onAdd = vi.fn().mockResolvedValue(undefined);
    render(<AddTaskInput onAdd={onAdd} />);
    const titleInput = screen.getByLabelText("New task title") as HTMLInputElement;
    const dateInput = screen.getByLabelText("Task due date") as HTMLInputElement;
    expect(dateInput).toBeInTheDocument();

    fireEvent.change(titleInput, { target: { value: "File taxes" } });
    fireEvent.change(dateInput, { target: { value: "2026-05-10" } });
    await act(async () => {
      fireEvent.click(screen.getByText("Add task"));
    });
    expect(onAdd).toHaveBeenCalledWith("File taxes", "2026-05-10");
    expect(titleInput.value).toBe("");
    expect(dateInput.value).toBe("");
  });

  it("does not submit an empty or whitespace-only title", () => {
    const onAdd = vi.fn();
    render(<AddTaskInput onAdd={onAdd} />);
    const input = screen.getByLabelText("New task title") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "   " } });
    fireEvent.click(screen.getByText("Add task"));
    expect(onAdd).not.toHaveBeenCalled();
  });
});

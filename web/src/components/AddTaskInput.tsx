import { FormEvent, useState } from "react";

interface Props {
  onAdd: (title: string, dueDate?: string | null) => Promise<void>;
}

export function AddTaskInput({ onAdd }: Props) {
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      await onAdd(trimmed, dueDate || null);
      setTitle("");
      setDueDate("");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="add-task" onSubmit={handleSubmit}>
      <input
        type="text"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Add a task and press Enter"
        aria-label="New task title"
        disabled={submitting}
        autoFocus
      />
      <input
        type="date"
        value={dueDate}
        onChange={(e) => setDueDate(e.target.value)}
        aria-label="Task due date"
        disabled={submitting}
      />
      <button type="submit" disabled={!title.trim() || submitting}>
        Add task
      </button>
    </form>
  );
}

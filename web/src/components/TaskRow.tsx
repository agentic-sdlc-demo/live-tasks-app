import { useState } from "react";
import { Priority, Task } from "../api/client";

interface Props {
  task: Task;
  onToggle: (task: Task) => void;
  onUpdate: (id: string, patch: Partial<Pick<Task, "title" | "priority" | "dueDate" | "starred">>) => void;
  onDelete: (id: string) => void;
}

export function getLocalTodayDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function dueBadgeClass(dueDate: string | null, status: string): string {
  if (!dueDate || status === "done") return "due-badge";
  const today = getLocalTodayDate();
  if (dueDate < today) return "due-badge overdue";
  if (dueDate === today) return "due-badge today";
  return "due-badge";
}

export function TaskRow({ task, onToggle, onUpdate, onDelete }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  return (
    <li className="task-row">
      <div className="task-row-main">
        <input
          type="checkbox"
          checked={task.status === "done"}
          onChange={() => onToggle(task)}
          aria-label={task.status === "done" ? `Reopen ${task.title}` : `Complete ${task.title}`}
        />
        <button
          type="button"
          className={`star-btn ${task.starred ? "starred" : ""}`}
          onClick={(e) => {
            e.stopPropagation();
            onUpdate(task.id, { starred: !task.starred });
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              e.stopPropagation();
              onUpdate(task.id, { starred: !task.starred });
            }
          }}
          aria-label={task.starred ? `Unstar ${task.title}` : `Star ${task.title}`}
          aria-pressed={task.starred}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill={task.starred ? "currentColor" : "none"}
            stroke="currentColor"
            strokeWidth="2"
          >
            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
          </svg>
        </button>
        <button className="task-title" onClick={() => setExpanded((v) => !v)}>
          {task.title}
        </button>
        <span className={`priority-chip priority-${task.priority}`}>{task.priority}</span>
        {task.dueDate && <span className={dueBadgeClass(task.dueDate, task.status)}>{task.dueDate}</span>}
      </div>
      {expanded && (
        <div className="task-row-detail">
          <label>
            Priority
            <select
              value={task.priority}
              onChange={(e) => onUpdate(task.id, { priority: e.target.value as Priority })}
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </label>
          <label>
            Due date
            <input
              type="date"
              value={task.dueDate ?? ""}
              onChange={(e) => onUpdate(task.id, { dueDate: e.target.value || null })}
            />
          </label>
          {confirmingDelete ? (
            <span className="confirm-delete">
              Delete this task?
              <button onClick={() => onDelete(task.id)}>Yes, delete</button>
              <button onClick={() => setConfirmingDelete(false)}>Cancel</button>
            </span>
          ) : (
            <button className="delete-btn" onClick={() => setConfirmingDelete(true)}>
              Delete
            </button>
          )}
        </div>
      )}
    </li>
  );
}

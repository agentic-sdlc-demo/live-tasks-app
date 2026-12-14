import { Task } from "../api/client";
import { EmptyState } from "./EmptyState";
import { TaskRow } from "./TaskRow";

interface Props {
  tasks: Task[];
  onToggle: (task: Task) => void;
  onUpdate: (id: string, patch: Partial<Pick<Task, "title" | "priority" | "dueDate" | "starred">>) => void;
  onDelete: (id: string) => void;
}

export function compareOpenTasks(a: Task, b: Task): number {
  // 1. Starred status descending (starred tasks first)
  if (a.starred !== b.starred) {
    return a.starred ? -1 : 1;
  }
  // 2. Due date ascending with nulls last
  if (a.dueDate !== b.dueDate) {
    if (a.dueDate !== null && b.dueDate !== null) {
      const cmp = a.dueDate.localeCompare(b.dueDate);
      if (cmp !== 0) return cmp;
    } else if (a.dueDate !== null && b.dueDate === null) {
      return -1;
    } else if (a.dueDate === null && b.dueDate !== null) {
      return 1;
    }
  }
  // 3. Creation date descending (newest first as tiebreaker)
  return (b.createdAt || "").localeCompare(a.createdAt || "");
}

export function TaskList({ tasks, onToggle, onUpdate, onDelete }: Props) {
  if (tasks.length === 0) return <EmptyState />;
  const open = tasks
    .filter((t) => t.status === "open")
    .sort(compareOpenTasks);
  const done = tasks
    .filter((t) => t.status === "done")
    .sort((a, b) => (b.starred ? 1 : 0) - (a.starred ? 1 : 0) || (b.completedAt || "").localeCompare(a.completedAt || ""));
  return (
    <div className="task-groups">
      <section>
        <h2>Open ({open.length})</h2>
        <ul>
          {open.map((t) => (
            <TaskRow key={t.id} task={t} onToggle={onToggle} onUpdate={onUpdate} onDelete={onDelete} />
          ))}
        </ul>
      </section>
      {done.length > 0 && (
        <details>
          <summary>Done ({done.length})</summary>
          <ul>
            {done.map((t) => (
              <TaskRow key={t.id} task={t} onToggle={onToggle} onUpdate={onUpdate} onDelete={onDelete} />
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

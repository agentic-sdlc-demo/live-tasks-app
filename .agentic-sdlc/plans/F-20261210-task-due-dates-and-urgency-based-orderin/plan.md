# LIVE-2: plan for agentic-sdlc-demo/live-tasks-app

| | |
|---|---|
| Design | .agentic-sdlc/plans/F-20261210-task-due-dates-and-urgency-based-orderin/design.md |
| Stories | LIVE-3, LIVE-4, LIVE-5, LIVE-6 |
| Repository | agentic-sdlc-demo/live-tasks-app (changes on agentic-sdlc/feature/F-20261210-task-due-dates-and-urgency-based-orderin) |

## Summary

Enable deadline capture, management, and urgency-based prioritization across both server and web client:
- Allow optional due dates upon task creation directly from the input form in the web UI.
- Update backend schema validation and OpenAPI spec to accept explicit `null` due dates on task creation.
- Ensure clearing a due date in task details sends an explicit `null` payload to persist removal in SQLite.
- Update backend list retrieval SQL queries to sort open tasks by urgency: starred status first, earliest due date next (unscheduled last), and creation date descending as tiebreaker, while keeping completed task ordering unchanged.
- Align client-side sorting and overdue/today badge calculations using local calendar date calculation to prevent timezone discrepancies.

## Changes

| File | Change | Story |
|---|---|---|
| `docs/openapi.yaml` | Update `CreateTaskRequest.properties.dueDate` to allow `type: [string, 'null']` | LIVE-3, LIVE-5 |
| `server/src/routes/tasks.ts` | Update `createTaskSchema` to `dueDate: dateShape.nullable().optional()` | LIVE-3 |
| `server/src/routes/tasks.ts` | Update `GET /lists/:listId/tasks` open tasks ordering to `"starred DESC, dueDate IS NULL, dueDate ASC, createdAt DESC"` | LIVE-5 |
| `web/src/api/client.ts` | Update `createTask(listId: string, input: { title: string; priority?: Priority; dueDate?: string | null }): Promise<Task>` | LIVE-3, LIVE-4 |
| `web/src/components/AddTaskInput.tsx` | Extend `Props` with `onAdd: (title: string, dueDate?: string | null) => Promise<void>`, add date input state and `<input type="date" aria-label="Task due date" />`, reset both fields on submit | LIVE-3 |
| `web/src/styles.css` | Add styling rule `.add-task input[type="date"] { flex: 0 0 150px; }` to maintain compact date input sizing | LIVE-3 |
| `web/src/components/TaskRow.tsx` | Export `getLocalTodayDate(): string`; update `dueBadgeClass` to use local date and overdue/today styling; update date input `onChange` to send `e.target.value || null` | LIVE-4, LIVE-6 |
| `web/src/components/TaskList.tsx` | Export `compareOpenTasks(a: Task, b: Task): number` implementing urgency sorting (starred DESC, dueDate ASC with nulls last, createdAt DESC); sort open tasks with comparator | LIVE-6 |
| `web/src/App.tsx` | Update `handleAdd(title: string, dueDate?: string | null)` to create optimistic task with `dueDate` and pass to `createTask`; update `loadTasks` to use `getLocalTodayDate()` | LIVE-3, LIVE-6 |
| `server/tests/validation.test.ts` | Add test cases verifying `POST /api/lists/:listId/tasks` accepts `{ title, dueDate: null }` and `{ title, dueDate: "YYYY-MM-DD" }` | LIVE-3 |
| `server/tests/tasks.test.ts` | Add tests verifying open task urgency ordering (starred, earliest due dates, unscheduled last, newest tiebreaker) and completed task ordering regression check | LIVE-5 |
| `web/tests/AddTaskInput.test.tsx` | Add unit tests for date input rendering, submitting with date string, submitting without date (passing `null`), and field resets | LIVE-3 |
| `web/tests/TaskRow.test.tsx` | Add unit tests verifying overdue badge styling for past due dates, today badge styling, suppression on done tasks, and date clearing passing `null` | LIVE-4, LIVE-6 |
| `web/tests/TaskList.test.tsx` | Add unit tests verifying open tasks render in urgency order matching server comparator logic | LIVE-6 |
| `web/e2e/tasklist.spec.ts` | Add E2E test verifying creating tasks with due dates, urgency sorting, overdue indicator rendering, and date updates | LIVE-3, LIVE-4, LIVE-6 |

## Order of work

1. **Server Validation and API Documentation (LIVE-3, LIVE-5)**
   - Update `CreateTaskRequest` schema in `docs/openapi.yaml` to permit nullable string for `dueDate`.
   - Update `createTaskSchema` in `server/src/routes/tasks.ts` to `dueDate: dateShape.nullable().optional()`.
   - Add tests in `server/tests/validation.test.ts` asserting that `POST /api/lists/:listId/tasks` accepts `{ title: "Task", dueDate: null }` and `{ title: "Task", dueDate: "2026-06-01" }`.

2. **Server Open Task Urgency Ordering (LIVE-5)**
   - Update SQL `orderBy` clause in `server/src/routes/tasks.ts` for open tasks to `"starred DESC, dueDate IS NULL, dueDate ASC, createdAt DESC"`.
   - Add tests in `server/tests/tasks.test.ts` testing open tasks retrieved in urgency order across mixed starred and scheduled/unscheduled tasks, tiebreakers on creation date, and regression check for done tasks.

3. **Frontend API Client & Clearing Deadlines (LIVE-3, LIVE-4)**
   - Update `createTask` signature in `web/src/api/client.ts` to accept `dueDate?: string | null`.
   - In `web/src/components/TaskRow.tsx`, update date input `onChange` handler to call `onUpdate(task.id, { dueDate: e.target.value || null })` so cleared dates serialize as `null`.
   - Add tests in `web/tests/TaskRow.test.tsx` verifying clearing date input calls `onUpdate` with `{ dueDate: null }`.

4. **Task Creation Form with Optional Due Date (LIVE-3)**
   - In `web/src/components/AddTaskInput.tsx`, add `dueDate` state, render native date input alongside title input with `aria-label="Task due date"`, and pass date (or `null` if empty) to `onAdd`.
   - In `web/src/styles.css`, configure `.add-task input[type="date"] { flex: 0 0 150px; }`.
   - In `web/src/App.tsx`, update `handleAdd` to receive `(title: string, dueDate?: string | null)`, initialize optimistic task `dueDate`, and call `createTask(activeListId, { title, dueDate: dueDate ?? null })`.
   - Add tests in `web/tests/AddTaskInput.test.tsx` asserting date input interactions, submit callback parameters, and form state reset.

5. **Client-Side Urgency Sorting & Overdue Highlighting (LIVE-6)**
   - In `web/src/components/TaskRow.tsx`, implement and export `getLocalTodayDate(): string` using local date components (`getFullYear()`, `getMonth() + 1`, `getDate()`).
   - Update `dueBadgeClass` in `TaskRow.tsx` to apply `due-badge overdue` when `dueDate < today`, `due-badge today` when `dueDate === today`, and default `due-badge` when status is done or future date.
   - In `web/src/components/TaskList.tsx`, implement and export `compareOpenTasks(a: Task, b: Task): number` matching backend urgency sorting; apply to open tasks list.
   - In `web/src/App.tsx`, use `getLocalTodayDate()` in `loadTasks` for `dueBefore` and `dueToday` filters.
   - Add tests in `web/tests/TaskRow.test.tsx` and `web/tests/TaskList.test.tsx` verifying overdue badge classes and urgency sorting.
   - Add Playwright E2E coverage in `web/e2e/tasklist.spec.ts`.

## Tests

Existing test patterns:
- Server: Vitest + Supertest with SQLite in-memory temporary database instances in `server/tests/*.test.ts`.
- Frontend: Vitest + React Testing Library (`render`, `screen`, `fireEvent`) in `web/tests/*.test.tsx`.
- E2E: Playwright in `web/e2e/*.spec.ts`.

### Tests by story

- **LIVE-3 (Capture optional due date on task creation)**:
  - `server/tests/validation.test.ts`: Test that `POST /api/lists/:listId/tasks` with `{ title: "New", dueDate: null }` returns HTTP 201 with `dueDate: null`.
  - `server/tests/validation.test.ts`: Test that `POST /api/lists/:listId/tasks` with `{ title: "New", dueDate: "2026-05-10" }` returns HTTP 201 with `dueDate: "2026-05-10"`.
  - `web/tests/AddTaskInput.test.tsx`: Test that date picker input exists with accessible label `Task due date`; test form submission with title and date calls `onAdd("Title", "2026-05-10")`; test submission without date calls `onAdd("Title", null)`; test both fields clear after submit.

- **LIVE-4 (Update and clear due dates from task details)**:
  - `web/tests/TaskRow.test.tsx`: Test that expanding task details and selecting a date calls `onUpdate` with the date string; clearing the date input fires `onUpdate` with `{ dueDate: null }`.
  - `server/tests/tasks.test.ts`: Test that `PATCH /api/tasks/:id` with `{ dueDate: null }` clears existing `dueDate` to `null` and updates `updatedAt`.

- **LIVE-5 (Sort open tasks by urgency in list retrieval API)**:
  - `server/tests/tasks.test.ts`: Test `GET /api/lists/:listId/tasks?status=open` with 4 tasks:
    1. Unstarred, unscheduled.
    2. Unstarred, scheduled for tomorrow.
    3. Unstarred, scheduled for today.
    4. Starred, scheduled next week.
    Assert response items arrive in order: `[starred task, due today, due tomorrow, unscheduled]`.
  - `server/tests/tasks.test.ts`: Test two tasks with identical due dates break ties by newest `createdAt DESC`.
  - `server/tests/tasks.test.ts`: Test `GET /api/lists/:listId/tasks?status=done` continues to sort by `starred DESC, completedAt DESC`.

- **LIVE-6 (Display open tasks by urgency and highlight overdue deadlines)**:
  - `web/tests/TaskRow.test.tsx`: Test open task with yesterday's local date renders badge with class `due-badge overdue`.
  - `web/tests/TaskRow.test.tsx`: Test open task with today's local date renders badge with class `due-badge today`.
  - `web/tests/TaskRow.test.tsx`: Test completed task with past due date renders badge with class `due-badge` (overdue indicator suppressed).
  - `web/tests/TaskList.test.tsx`: Test open tasks collection renders ordered according to `compareOpenTasks` criteria (starred first, earlier due dates next, unscheduled last).
  - `web/e2e/tasklist.spec.ts`: E2E verification of task creation with due dates, sorting order, and badge display.

## Risks

- **HTML5 Date Picker UI**: Native `<input type="date">` UI varies across browsers, but standardizes value formatting to `YYYY-MM-DD`. Native input matches existing date inputs in `TaskRow.tsx`.
- **Date boundary across midnight**: Tab inactivity across midnight can make cached date comparisons slightly stale; recalculating `getLocalTodayDate()` on fetch and renders ensures indicators stay aligned without full page reloads.

## Out of scope

- Task reminders, email/push notifications.
- Recurring tasks or recurring due-date schedules.
- Specific time-of-day granularity (hours and minutes).
- Time zone handling beyond the browser's local calendar day (`YYYY-MM-DD`).

## Open questions

None.

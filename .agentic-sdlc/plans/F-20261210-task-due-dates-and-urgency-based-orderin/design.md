# LIVE-2: Task Due Dates and Urgency-Based Ordering

| | |
|---|---|
| Feature | LIVE-2 |
| Stories | LIVE-3, LIVE-4, LIVE-5, LIVE-6 |
| Target repositories | agentic-sdlc-demo/live-tasks-app |
| Knowledge tags | evaluation-tasks |
| Status | Draft |

## Context
In the current Tasklist application, tasks can hold an optional `dueDate` field in the database, but user workflows cannot take full advantage of deadline scheduling:
- Users cannot specify a due date at task creation time via the web UI; the creation form only accepts a title string.
- Backend schema validation (`createTaskSchema`) requires `dueDate` to be an ISO-8601 string if supplied (`dateShape.optional()`) and does not permit explicit `null`, causing failures when web clients send `{ dueDate: null }`.
- In `TaskRow.tsx`, clearing a due date sets `dueDate` to `undefined` (`e.target.value || undefined`), which strips the property during JSON serialization and prevents clearing existing deadlines on the server.
- The task list endpoint (`GET /lists/:listId/tasks`) orders open tasks solely by `starred DESC, createdAt DESC`, burying tasks with pressing deadlines under newly created or unscheduled tasks.
- Overdue and due-today indicators are evaluated against a UTC-derived date string (`new Date().toISOString().slice(0, 10)`), causing off-by-one status bugs for users whose local calendar date differs from UTC.
- Client-side sorting logic in `TaskList.tsx` does not account for due dates, resulting in visual flicker and discrepancy between optimistic updates and server responses.

Addressing these technical findings will ensure that task deadlines can be captured immediately upon creation, edited, cleared, and prioritized consistently across the API and user interface.

## Goals
- Allow users to set an optional due date directly when creating a task in `AddTaskInput.tsx` (LIVE-3).
- Update server request validation (`createTaskSchema`) to permit nullable due dates (`dateShape.nullable().optional()`) and keep `docs/openapi.yaml` aligned (LIVE-3, LIVE-5).
- Allow users to edit or clear existing due dates in `TaskRow.tsx`, sending an explicit `null` payload to clear deadlines in the database (LIVE-4).
- Ensure client API methods (`createTask`, `updateTask`) in `web/src/api/client.ts` support `dueDate?: string | null` and preserve `null` across JSON serialization (LIVE-3, LIVE-4).
- Update the open tasks query in `server/src/routes/tasks.ts` to order by urgency: starred status first, earliest due date next (unscheduled tasks last), and creation date descending as tiebreaker (LIVE-5).
- Implement local browser calendar date calculation (`getFullYear()`, `getMonth()`, `getDate()`) in `TaskRow.tsx` and `App.tsx` for overdue and today calculations (LIVE-6).
- Align client-side sorting in `TaskList.tsx` and `App.tsx` with server urgency ordering for seamless optimistic UI updates (LIVE-6).

## Non-goals
- Task reminders, email alerts, or push notifications.
- Recurring tasks or recurring due-date schedules.
- Specific time-of-day granularity (hours, minutes, seconds).
- Time zone conversions beyond the browser's local calendar date (`YYYY-MM-DD`).
- Custom or user-configurable multi-column sort orders in the UI.

## Design

### Components

#### 1. Server Routes (`server/src/routes/tasks.ts`)
- **`createTaskSchema`**:
  Update definition from:
  ```ts
  dueDate: dateShape.optional(),
  ```
  to:
  ```ts
  dueDate: dateShape.nullable().optional(),
  ```
  This allows both omitted (`undefined`) and explicit `null` payloads without failing validation.
- **Open tasks query sorting**:
  In `GET /lists/:listId/tasks`, update `orderBy` construction:
  ```ts
  const orderBy =
    req.query.status === "done"
      ? "starred DESC, completedAt DESC"
      : "starred DESC, dueDate IS NULL, dueDate ASC, createdAt DESC";
  ```
  In SQLite, `dueDate IS NULL` evaluates to `0` when `dueDate` is not null and `1` when `dueDate` is null. Sorting `dueDate IS NULL ASC` places all scheduled tasks before unscheduled tasks. Within scheduled tasks, `dueDate ASC` sorts from earliest to latest date. Within unscheduled tasks (or equal due dates), `createdAt DESC` acts as the final tiebreaker.
- **Completion sorting integrity**:
  Ensure `req.query.status === "done"` retains the existing `starred DESC, completedAt DESC` sorting clause.

#### 2. API Documentation (`docs/openapi.yaml`)
- Update `CreateTaskRequest` schema under `components.schemas.CreateTaskRequest` to allow `null` for `dueDate`:
  ```yaml
  dueDate:
    type:
      - string
      - 'null'
    pattern: '^\d{4}-\d{2}-\d{2}$'
    description: Optional due date for the task in YYYY-MM-DD format, or null
  ```

#### 3. Frontend API Client (`web/src/api/client.ts`)
- Update `createTask` input parameter type:
  ```ts
  export async function createTask(
    listId: string,
    input: { title: string; priority?: Priority; dueDate?: string | null },
  ): Promise<Task>
  ```
- Ensure `updateTask` accepts `patch: Partial<Pick<Task, "title" | "priority" | "dueDate" | "starred">>`, where `Task["dueDate"]` is `string | null`.
- When `dueDate: null` is passed into `JSON.stringify(patch)` or `JSON.stringify(input)`, standard JSON serialization preserves `"dueDate": null`.

#### 4. Task Creation Form (`web/src/components/AddTaskInput.tsx`)
- Extend component props:
  ```ts
  interface Props {
    onAdd: (title: string, dueDate?: string | null) => Promise<void>;
  }
  ```
- Add a local state variable `const [dueDate, setDueDate] = useState("")`.
- Render an HTML date picker input alongside the task title text input:
  ```tsx
  <input
    type="date"
    value={dueDate}
    onChange={(e) => setDueDate(e.target.value)}
    aria-label="Task due date"
    disabled={submitting}
  />
  ```
- On form submit:
  - If `dueDate` is non-empty string, pass `dueDate`; if empty, pass `null`.
  - In `finally` block on submit completion, reset both `title` and `dueDate` states to `""`.

#### 5. Task Row Component (`web/src/components/TaskRow.tsx`)
- **Local Date Utility**:
  Replace UTC date calculation with local calendar date components:
  ```ts
  export function getLocalTodayDate(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
  ```
- **Due Badge Evaluation**:
  ```ts
  function dueBadgeClass(dueDate: string | null, status: string): string {
    if (!dueDate || status === "done") return "due-badge";
    const today = getLocalTodayDate();
    if (dueDate < today) return "due-badge overdue";
    if (dueDate === today) return "due-badge today";
    return "due-badge";
  }
  ```
  Overdue visual indicators (`due-badge overdue`) are applied when an open task has `dueDate < today`. If `dueDate === today`, the `due-badge today` class is used. If `status === "done"`, overdue classes are suppressed.
- **Clearing Due Date**:
  Update date input `onChange` handler:
  ```tsx
  <input
    type="date"
    value={task.dueDate ?? ""}
    onChange={(e) => onUpdate(task.id, { dueDate: e.target.value || null })}
  />
  ```
  When the input is cleared, `e.target.value` is `""`, passing `null` rather than `undefined`.

#### 6. Task List & Client Urgency Comparator (`web/src/components/TaskList.tsx` & `web/src/App.tsx`)
- Extract a client-side urgency comparator for open tasks matching the backend SQL ordering:
  ```ts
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
  ```
- In `TaskList.tsx`:
  - Filter open tasks and sort using `compareOpenTasks`.
  - Done tasks remain sorted by `(b.starred ? 1 : 0) - (a.starred ? 1 : 0) || (b.completedAt || "").localeCompare(a.completedAt || "")`.
- In `App.tsx`:
  - Update `loadTasks` to use `getLocalTodayDate()` for the `dueBefore` filter query param (`filters.overdue ? today : undefined`) and client-side `dueToday` filter (`t.dueDate === today`).
  - In `handleAdd`:
    ```ts
    async function handleAdd(title: string, dueDate?: string | null) {
      if (!activeListId) return;
      const optimistic: Task = {
        id: `optimistic-${Date.now()}`,
        listId: activeListId,
        title,
        status: "open",
        priority: "medium",
        dueDate: dueDate ?? null,
        starred: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        completedAt: null,
      };
      setTasks((prev) => [optimistic, ...prev]);
      try {
        const created = await createTask(activeListId, { title, dueDate: dueDate ?? null });
        setTasks((prev) => prev.map((t) => (t.id === optimistic.id ? created : t)));
      } catch (err) {
        setTasks((prev) => prev.filter((t) => t.id !== optimistic.id));
        showToast(err instanceof ApiError ? err.message : "Couldn't add task");
      }
    }
    ```
    Because `TaskList.tsx` runs `compareOpenTasks` over open tasks on render, the newly inserted optimistic task immediately slots into its exact sorted position based on urgency.

### Interfaces

#### API Endpoints

1. **`POST /api/lists/:listId/tasks`**
   - **Request Headers**: `Content-Type: application/json`
   - **Request Body**:
     ```json
     {
       "title": "Quarterly taxes",
       "priority": "high",
       "dueDate": "2026-04-15"
     }
     ```
     Or without due date:
     ```json
     {
       "title": "Quarterly taxes",
       "dueDate": null
     }
     ```
   - **Validation**:
     - `title`: string, min 1, max 200, trimmed.
     - `priority`: optional enum `"low" | "medium" | "high"`.
     - `dueDate`: optional, nullable ISO-8601 date string conforming to `/^\d{4}-\d{2}-\d{2}$/`.
   - **Response**: `201 Created`
     ```json
     {
       "id": "c1388b3f-1d88-4e8c-8f19-b22303c20df8",
       "listId": "69ef7e6f-1294-47b2-a461-8848ba3da507",
       "title": "Quarterly taxes",
       "status": "open",
       "priority": "high",
       "dueDate": "2026-04-15",
       "starred": false,
       "createdAt": "2026-04-01T12:00:00.000Z",
       "updatedAt": "2026-04-01T12:00:00.000Z",
       "completedAt": null
     }
     ```
   - **Errors**: `400 validation_error`, `404 not_found`, `429 rate_limited`.

2. **`PATCH /api/tasks/:id`**
   - **Request Body**:
     To set or update a date:
     ```json
     {
       "dueDate": "2026-04-20"
     }
     ```
     To clear a date:
     ```json
     {
       "dueDate": null
     }
     ```
   - **Response**: `200 OK` with updated `TaskResponse`.
   - **Errors**: `400 validation_error`, `404 not_found`, `429 rate_limited`.

3. **`GET /api/lists/:listId/tasks?status=open`**
   - **Query Parameters**:
     - `status`: `"open"` | `"done"`
     - `priority`: `"low"` | `"medium"` | `"high"`
     - `dueBefore`: string `YYYY-MM-DD`
     - `limit`: integer, 1 to 200 (default 50)
     - `offset`: integer, >= 0 (default 0)
   - **Response**: `200 OK`
     ```json
     {
       "items": [
         {
           "id": "task-starred",
           "starred": true,
           "dueDate": "2026-05-01",
           "createdAt": "2026-03-01T00:00:00.000Z"
         },
         {
           "id": "task-urgent",
           "starred": false,
           "dueDate": "2026-04-10",
           "createdAt": "2026-03-15T00:00:00.000Z"
         },
         {
           "id": "task-later",
           "starred": false,
           "dueDate": "2026-04-20",
           "createdAt": "2026-03-10T00:00:00.000Z"
         },
         {
           "id": "task-unscheduled",
           "starred": false,
           "dueDate": null,
           "createdAt": "2026-03-20T00:00:00.000Z"
         }
       ],
       "total": 4
     }
     ```

### Data
- **Database Schema**: The existing SQLite `tasks` table already has a nullable `dueDate TEXT` column. No DDL migration is required.
- **Sorting Logic**:
  SQLite treats `NULL` values as smaller than non-null values in `ASC` order by default. Using the explicit predicate `dueDate IS NULL` evaluates to `0` for non-null and `1` for null, ensuring nulls always sort after non-null dates when combined with `dueDate ASC`.

### Flows

#### Flow 1: Task Creation with Due Date
1. User types "File tax return" into the title input in `AddTaskInput`.
2. User selects `2026-04-15` via the adjacent date picker input.
3. User submits form (Enter key or clicking "Add task").
4. `AddTaskInput` invokes `onAdd("File tax return", "2026-04-15")`.
5. `App.tsx` generates an optimistic task with `dueDate: "2026-04-15"`, prepends it to state, and triggers `createTask(activeListId, { title, dueDate: "2026-04-15" })`.
6. `TaskList` immediately sorts the optimistic task into position via `compareOpenTasks`.
7. `POST /api/lists/:listId/tasks` validates and inserts the row with `dueDate = '2026-04-15'`, returning `201 Created`.
8. `App.tsx` reconciles the optimistic task with the server response. `AddTaskInput` clears both input fields.

#### Flow 2: Clearing an Existing Due Date
1. User clicks an open task row to expand details in `TaskRow`.
2. User clears the date in the `<input type="date" />` field.
3. Input change event fires with `e.target.value = ""`.
4. `TaskRow` calls `onUpdate(task.id, { dueDate: null })`.
5. `App.tsx` applies optimistic update setting `task.dueDate = null`, re-evaluating urgency order via `compareOpenTasks` (moving task to unscheduled section).
6. Client invokes `updateTask(task.id, { dueDate: null })`, issuing `PATCH /api/tasks/:id` with `{"dueDate": null}`.
7. Backend updates `tasks` setting `dueDate = NULL, updatedAt = ?`.
8. `TaskRow` re-renders with the date badge removed.

#### Flow 3: Viewing Urgency-Ordered Tasks & Highlighting
1. User loads the active list. `App.tsx` calculates local date string `today` using `getLocalTodayDate()`.
2. `listTasks` fetches open tasks, returned from server sorted by:
   1. `starred DESC`
   2. `dueDate IS NULL ASC`
   3. `dueDate ASC`
   4. `createdAt DESC`
3. `TaskList.tsx` renders open tasks in the exact matching urgency order.
4. For each task:
   - If `status === "open"` and `dueDate < today`: renders badge with class `due-badge overdue`.
   - If `status === "open"` and `dueDate === today`: renders badge with class `due-badge today`.
   - If `status === "open"` and `dueDate > today`: renders badge with class `due-badge`.
   - If `status === "done"`: overdue/today styling is suppressed (`due-badge`).

## Alternatives considered
- **Client-only Sorting vs Server Sorting**: Sorting only on the client was rejected because paginated queries (`limit`, `offset`) would return an arbitrary slice of tasks, missing urgent items from later pages. Both client and server must share identical sorting criteria.
- **UTC Date (`toISOString().slice(0, 10)`) vs Browser Local Date**: UTC slice causes tasks to appear overdue prematurely or late for users in GMT-8 or GMT+10 time zones. Using `getFullYear()`, `getMonth() + 1`, and `getDate()` adheres to the user's actual calendar day.
- **Sending empty string `""` vs `null`**: SQLite and the OpenAPI schema treat empty string as a distinct non-date value. Normalizing cleared dates to `null` prevents schema validation failures and ensures consistent database representation of absent values.

## Security and privacy
- **Input Sanitization & Validation**:
  - `dueDate` is strictly verified with regex `^\d{4}-\d{2}-\d{2}$` or `null`. Invalid formats (e.g., `not-a-date` or SQL injection payloads) are rejected with `400 validation_error`.
  - Title and priority validation constraints remain strictly enforced.
- **Injection Prevention**:
  - Sorting clauses in `server/src/routes/tasks.ts` use hard-coded SQL strings (`"starred DESC, dueDate IS NULL, dueDate ASC, createdAt DESC"`), avoiding dynamic string interpolation from untrusted user parameters.
- **Audit Logging**:
  - `audit("task.create", id)` and `audit("task.update", id)` continue to execute on all creations and patches.
- **Rate Limiting**:
  - Existing rate limiting middleware on POST and PATCH endpoints remains active.

## Test approach

### Automated Backend Tests (`server/tests/tasks.test.ts` & `server/tests/validation.test.ts`)
1. **Creation with explicit null and valid dueDate**:
   - `POST /api/lists/:listId/tasks` with `{ title: "Scheduled", dueDate: "2026-06-01" }` returns `201` and `dueDate: "2026-06-01"`.
   - `POST /api/lists/:listId/tasks` with `{ title: "Unscheduled", dueDate: null }` returns `201` and `dueDate: null`.
2. **Open task urgency sorting**:
   - Create 4 tasks: (T1: unstarred, no due date), (T2: unstarred, due tomorrow), (T3: unstarred, due today), (T4: starred, due next week).
   - `GET /api/lists/:listId/tasks?status=open` returns tasks in order: `[T4, T3, T2, T1]`.
   - Create two tasks with identical due dates; verify ordering sorts newest `createdAt` first.
3. **Completed task sorting regression check**:
   - Verify `GET /api/lists/:listId/tasks?status=done` continues to order by `starred DESC, completedAt DESC`.
4. **Patching and clearing due date**:
   - `PATCH /api/tasks/:id` with `{ dueDate: "2026-07-01" }` updates date and returns `200`.
   - `PATCH /api/tasks/:id` with `{ dueDate: null }` sets `dueDate` to `null` and updates `updatedAt`.
   - Verify `PATCH /api/tasks/:id` with `{ dueDate: "invalid-date" }` returns `400`.
5. **OpenAPI delivery test (`server/tests/docs.test.ts`)**:
   - Verify `docs/openapi.yaml` delivers valid YAML and `CreateTaskRequest` reflects nullable `dueDate`.

### Automated & Unit Frontend Tests
1. **`AddTaskInput.test.tsx`**:
   - Render form, assert optional date input is present with `aria-label="Task due date"`.
   - Type title, select date, submit form: assert `onAdd` is called with title and date.
   - Type title without selecting date, submit: assert `onAdd` is called with title and `null`.
   - Assert both input fields are reset to empty string after submission.
2. **`TaskRow.test.tsx`**:
   - Given an open task with `dueDate` yesterday, assert badge contains `due-badge overdue`.
   - Given an open task with `dueDate` today (local browser date), assert badge contains `due-badge today`.
   - Given a completed task with past `dueDate`, assert badge class is `due-badge` (overdue suppressed).
   - Clear date input, assert `onUpdate` is called with `{ dueDate: null }`.
3. **`TaskList.test.tsx`**:
   - Render open tasks with varying starred, due date, and creation dates; assert DOM ordering matches urgency criteria.

## Rollout and operations
- **Deployment Sequencing**: Deploy backend changes prior to frontend updates so older servers are not presented with `{ dueDate: null }` payloads before `createTaskSchema` permits them.
- **Zero-Downtime Deployment**: The backend SQLite schema already contains `dueDate TEXT` permitting null values.
- **Backward Compatibility**: Existing clients sending requests without `dueDate` or with omitted fields will continue to function without interruption.
- **Rollback Plan**: If issues arise, reverting server route and frontend build preserves database records intact without requiring database downgrades.

## Risks
- **Browser Date Picker Discrepancies**: Different desktop and mobile browsers render `<input type="date">` with different UI controls. Since native HTML5 date input standardizes the `.value` string format to `YYYY-MM-DD`, behavioral consistency is maintained across browsers.
- **Overnight Tab Inactivity**: If a user leaves the application open across midnight, the local cached "today" string may become stale until next reload or task refetch. This is mitigated by recomputing `getLocalTodayDate()` upon list refetches and task updates.

## Open questions
- None.

## Story coverage

| Story | Sections |
|---|---|
| LIVE-3 | Design > Components, Design > Interfaces, Design > Flows, Test approach |
| LIVE-4 | Design > Components, Design > Interfaces, Design > Flows, Test approach |
| LIVE-5 | Design > Components, Design > Interfaces, Design > Data, Test approach |
| LIVE-6 | Design > Components, Design > Interfaces, Design > Flows, Test approach |

## Sources
- [server/src/routes/tasks.ts](https://github.com/agentic-sdlc-demo/live-tasks-app/blob/main/server/src/routes/tasks.ts)
- [server/tests/tasks.test.ts](https://github.com/agentic-sdlc-demo/live-tasks-app/blob/main/server/tests/tasks.test.ts)
- [server/tests/validation.test.ts](https://github.com/agentic-sdlc-demo/live-tasks-app/blob/main/server/tests/validation.test.ts)
- [docs/openapi.yaml](https://github.com/agentic-sdlc-demo/live-tasks-app/blob/main/docs/openapi.yaml)
- [web/src/api/client.ts](https://github.com/agentic-sdlc-demo/live-tasks-app/blob/main/web/src/api/client.ts)
- [web/src/components/AddTaskInput.tsx](https://github.com/agentic-sdlc-demo/live-tasks-app/blob/main/web/src/components/AddTaskInput.tsx)
- [web/src/components/TaskRow.tsx](https://github.com/agentic-sdlc-demo/live-tasks-app/blob/main/web/src/components/TaskRow.tsx)
- [web/src/components/TaskList.tsx](https://github.com/agentic-sdlc-demo/live-tasks-app/blob/main/web/src/components/TaskList.tsx)
- [web/src/App.tsx](https://github.com/agentic-sdlc-demo/live-tasks-app/blob/main/web/src/App.tsx)
- [web/src/styles.css](https://github.com/agentic-sdlc-demo/live-tasks-app/blob/main/web/src/styles.css)

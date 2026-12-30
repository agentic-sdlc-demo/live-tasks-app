# Feature: Task Due Dates and Urgency-Based Ordering

Users currently lack the ability to specify due dates when creating tasks or view tasks sorted by urgency, causing impending deadlines to get buried beneath newer or unprioritized items. This feature enables optional due dates upon task creation, ensures full support for editing and clearing due dates across the web client and API, clearly highlights overdue open tasks, and orders open tasks by urgency: starred status first, earliest due dates next (with unscheduled tasks last), and creation date as a tiebreaker. Originates from the [Task Due Dates brief](https://github.com/agentic-sdlc-demo/app-source/blob/868a12ce053c0eca7dec9a1bd0d8a3b6a6eaceb9/docs/openapi.yaml).

High-level estimate: S (about 1-2 weeks for one team): Modifying SQLite queries and frontend comparators with null handling, plus adding date capture to the creation form.

## User stories

### Capture optional due date on task creation in web UI
As a Tasklist user, I want to specify an optional due date when adding a task, so that I can schedule deadlines immediately without opening the task details.

Story points: 2 (Extending AddTaskInput with an optional date input and wiring dueDate to the creation API call and optimistic state)

Acceptance criteria:
- Given the task creation form, when viewing the input area, then an optional date picker input is displayed alongside the task title field.
- Given a valid task title and a selected due date in YYYY-MM-DD format, when submitting the creation form, then a new task is created via POST `/lists/:listId/tasks` with the specified `dueDate`.
- Given a valid task title without a due date, when submitting the creation form, then a new task is created with `dueDate` set to `null`.
- Given a submitted task form, when creation completes, then both title and due date input fields are reset to empty.

### Update and clear due dates from task details
As a Tasklist user, I want to edit or clear an existing task's due date, so that I can adjust deadlines as priorities change or remove dates when no longer needed.

Story points: 2 (Updating TaskRow change handlers to send null on clear instead of undefined, verifying API client and patch persistence)

Acceptance criteria:
- Given an expanded task row with an existing due date, when a new valid date is selected, then PATCH `/tasks/:id` is sent with the updated `dueDate` string and the row reflects the new date.
- Given an expanded task row with an existing due date, when the date input is cleared, then PATCH `/tasks/:id` is sent with `dueDate` set to `null` and the task's due date badge is removed.
- Given an open task with no due date, when a date is selected in the details panel, then PATCH `/tasks/:id` is sent with the new date and a due badge is displayed on the row.

### Sort open tasks by urgency in list retrieval API
As a Tasklist user, I want open tasks returned in urgency order by default from the server, so that urgent and starred items appear first when tasks are loaded.

Story points: 3 (Updating SQL order clause in GET `/lists/:listId/tasks` for SQLite null-safe sorting and updating backend route tests)

Acceptance criteria:
- Given open tasks with mixed due dates and starred statuses, when GET `/lists/:listId/tasks` is called with `status=open`, then results are ordered with starred tasks first (`starred DESC`), followed by unstarred tasks.
- Given open tasks with the same starred status, when tasks are retrieved, then tasks with due dates appear before tasks without due dates, ordered from earliest due date to latest (`dueDate ASC` with nulls last).
- Given open tasks with no due date and identical starred status, when tasks are retrieved, then they appear after scheduled tasks, ordered by creation date descending (`createdAt DESC`).
- Given completed tasks, when GET `/lists/:listId/tasks` is called with `status=done`, then ordering remains `starred DESC, completedAt DESC` without regression.

### Display open tasks by urgency and highlight overdue deadlines
As a Tasklist user, I want open tasks displayed by urgency and overdue tasks clearly flagged, so that I can quickly recognize tasks that require immediate attention.

Story points: 3 (Implementing multi-criteria comparator in TaskList.tsx and verifying local date overdue badge styling in TaskRow.tsx)

Acceptance criteria:
- Given a list of open tasks, when rendered in the UI, then tasks are ordered by starred status first, followed by due date ascending (`dueDate ASC` with nulls last), and by creation date descending for ties.
- Given an open task with a due date prior to today's local browser date (`YYYY-MM-DD`), when displayed, then its due badge has the overdue visual indicator styling (`due-badge overdue`).
- Given an open task with today's local browser date as its due date, when displayed, then its due badge shows the today indicator styling (`due-badge today`) rather than overdue.
- Given a task marked as done with a past due date, when displayed in the Done section, then the overdue indicator styling is suppressed.

## Jira
- Proposed epic: Task Planning and Scheduling: Core scheduling capabilities including due dates, urgency tracking, and time-based task organization.
- Extends open feature: none
- Possible duplicate stories: none

## Out of scope
- Task reminders and push/email notifications.
- Recurring tasks and recurring due date rules.
- Time zones beyond the browser's local calendar date (`YYYY-MM-DD`).
- Specific time-of-day granularity (hours and minutes) on deadlines.

## Open questions
- None at this stage.

## Sources
- [server/src/routes/tasks.ts](https://github.com/agentic-sdlc-demo/app-source/blob/868a12ce053c0eca7dec9a1bd0d8a3b6a6eaceb9/server/src/routes/tasks.ts)
- [docs/openapi.yaml](https://github.com/agentic-sdlc-demo/app-source/blob/868a12ce053c0eca7dec9a1bd0d8a3b6a6eaceb9/docs/openapi.yaml)
- [web/src/components/TaskRow.tsx](https://github.com/agentic-sdlc-demo/app-source/blob/868a12ce053c0eca7dec9a1bd0d8a3b6a6eaceb9/web/src/components/TaskRow.tsx)
- [web/src/components/AddTaskInput.tsx](https://github.com/agentic-sdlc-demo/app-source/blob/868a12ce053c0eca7dec9a1bd0d8a3b6a6eaceb9/web/src/components/AddTaskInput.tsx)
- [web/src/components/TaskList.tsx](https://github.com/agentic-sdlc-demo/app-source/blob/868a12ce053c0eca7dec9a1bd0d8a3b6a6eaceb9/web/src/components/TaskList.tsx)
- [web/src/api/client.ts](https://github.com/agentic-sdlc-demo/app-source/blob/868a12ce053c0eca7dec9a1bd0d8a3b6a6eaceb9/web/src/api/client.ts)
- [web/src/App.tsx](https://github.com/agentic-sdlc-demo/app-source/blob/868a12ce053c0eca7dec9a1bd0d8a3b6a6eaceb9/web/src/App.tsx)
- [web/src/styles.css](https://github.com/agentic-sdlc-demo/app-source/blob/868a12ce053c0eca7dec9a1bd0d8a3b6a6eaceb9/web/src/styles.css)

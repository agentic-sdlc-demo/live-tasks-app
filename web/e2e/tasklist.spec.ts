import { expect, test } from "@playwright/test";

// Exercises the SPEC-001 acceptance criteria end to end against a running
// deployment. Requires `npx playwright install` for browser binaries — not
// run in the sandbox that produced this PR; run it against a real deploy.
test("captures, completes, and deletes a task", async ({ page }) => {
  await page.goto("/");

  const input = page.getByLabel("New task title");
  await input.fill("Write the demo script");
  await input.press("Enter");
  await expect(page.getByText("Write the demo script")).toBeVisible();

  await page.getByLabel("Complete Write the demo script").check();
  await expect(page.getByText(/^Done \(\d+\)$/)).toBeVisible();

  await page.getByRole("button", { name: "Write the demo script" }).click();
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Yes, delete" }).click();
  await expect(page.getByText("Write the demo script")).toHaveCount(0);
});

test("stars a list, verifies switcher pinning, switches active list, and persists across reload", async ({
  page,
  request,
}) => {
  // Create a second list to switch between
  const createRes = await request.post("/api/lists", { data: { name: "Work Projects" } });
  expect(createRes.ok()).toBeTruthy();

  await page.goto("/");

  // 1. Verify default list is selected
  const switcher = page.getByRole("combobox");
  await expect(switcher).toContainText("My Tasks");

  // 2. Star the default list
  const starBtn = page.getByRole("button", { name: "Star My Tasks" });
  await starBtn.click();
  await expect(page.getByRole("button", { name: "Unstar My Tasks" })).toBeVisible();

  // 3. Open list switcher and verify "My Tasks" is in the Starred section
  await switcher.click();
  const starredGroup = page.getByRole("group", { name: "Starred Lists" });
  await expect(starredGroup).toBeVisible();
  await expect(starredGroup).toContainText("My Tasks");

  // 4. Select "Work Projects" from the switcher
  await page.getByRole("option", { name: "Work Projects" }).click();
  await expect(switcher).toContainText("Work Projects");

  // Add a task in "Work Projects"
  const input = page.getByLabel("New task title");
  await input.fill("Launch Q2 Goals");
  await input.press("Enter");
  await expect(page.getByText("Launch Q2 Goals")).toBeVisible();

  // 5. Reload page and verify persistence from localStorage
  await page.reload();
  await expect(page.getByRole("combobox")).toContainText("Work Projects");
  await expect(page.getByText("Launch Q2 Goals")).toBeVisible();
});

test("creates tasks with due dates, sorts by urgency, highlights overdue tasks, and updates/clears dates", async ({
  page,
  request,
}) => {
  const formatLocalDate = (offsetDays: number) => {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const yesterday = formatLocalDate(-1);
  const tomorrow = formatLocalDate(1);

  const listRes = await request.post("/api/lists", { data: { name: "Urgency E2E" } });
  expect(listRes.ok()).toBeTruthy();

  await page.goto("/");
  await page.getByRole("combobox").click();
  await page.getByRole("option", { name: "Urgency E2E" }).click();

  const titleInput = page.getByLabel("New task title");
  const dateInput = page.getByLabel("Task due date");

  // 1. Create unscheduled task
  await titleInput.fill("Unscheduled task");
  await page.getByRole("button", { name: "Add task" }).click();
  await expect(page.getByText("Unscheduled task")).toBeVisible();

  // 2. Create task due tomorrow
  await titleInput.fill("Future task");
  await dateInput.fill(tomorrow);
  await page.getByRole("button", { name: "Add task" }).click();
  await expect(page.getByText("Future task")).toBeVisible();

  // 3. Create overdue task (due yesterday)
  await titleInput.fill("Overdue task");
  await dateInput.fill(yesterday);
  await page.getByRole("button", { name: "Add task" }).click();
  await expect(page.getByText("Overdue task")).toBeVisible();

  // Verify urgency ordering: Overdue -> Future -> Unscheduled
  const openTitles = page.locator("section ul .task-title");
  await expect(openTitles).toHaveText(["Overdue task", "Future task", "Unscheduled task"]);

  // Verify overdue badge styling
  const overdueRow = page.locator("li.task-row", { hasText: "Overdue task" });
  await expect(overdueRow.locator(".due-badge")).toHaveClass(/overdue/);

  // 4. Expand Overdue task and clear its due date
  await page.getByRole("button", { name: "Overdue task" }).click();
  await overdueRow.getByLabel("Due date").fill("");
  await expect(overdueRow.locator(".due-badge")).toHaveCount(0);

  // Reload to verify cleared due date persisted and ordering matches server
  await page.reload();
  await expect(page.getByRole("combobox")).toContainText("Urgency E2E");
  const reloadedTitles = page.locator("section ul .task-title");
  await expect(reloadedTitles).toHaveText(["Future task", "Overdue task", "Unscheduled task"]);
});

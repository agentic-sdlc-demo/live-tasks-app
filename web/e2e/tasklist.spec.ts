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

test("creates tasks with due dates, orders by urgency, highlights overdue dates, and clears dates", async ({
  page,
}) => {
  await page.goto("/");

  const today = new Date();
  const yyyy = today.getFullYear();
  const mm = String(today.getMonth() + 1).padStart(2, "0");
  const dd = String(today.getDate()).padStart(2, "0");

  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const yStr = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, "0")}-${String(yesterday.getDate()).padStart(2, "0")}`;

  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  const tStr = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, "0")}-${String(tomorrow.getDate()).padStart(2, "0")}`;

  const titleInput = page.getByLabel("New task title");
  const dateInput = page.getByLabel("Task due date");

  // 1. Create unscheduled task
  await titleInput.fill("E2E Unscheduled");
  await page.getByRole("button", { name: "Add task" }).click();
  await expect(page.getByText("E2E Unscheduled")).toBeVisible();

  // 2. Create task due tomorrow
  await titleInput.fill("E2E Tomorrow");
  await dateInput.fill(tStr);
  await page.getByRole("button", { name: "Add task" }).click();
  await expect(page.getByText("E2E Tomorrow")).toBeVisible();

  // 3. Create task due yesterday (overdue)
  await titleInput.fill("E2E Overdue");
  await dateInput.fill(yStr);
  await page.getByRole("button", { name: "Add task" }).click();
  await expect(page.getByText("E2E Overdue")).toBeVisible();

  // Check overdue indicator
  const overdueBadge = page.locator(".due-badge.overdue");
  await expect(overdueBadge).toBeVisible();
  await expect(overdueBadge).toContainText(yStr);

  // Check open list ordering: Overdue -> Tomorrow -> Unscheduled
  const openSection = page.getByRole("heading", { name: /^Open/ }).locator("..");
  const taskTitles = openSection.locator(".task-title");
  await expect(taskTitles.nth(0)).toHaveText("E2E Overdue");
  await expect(taskTitles.nth(1)).toHaveText("E2E Tomorrow");
  await expect(taskTitles.nth(2)).toHaveText("E2E Unscheduled");

  // 4. Update date from details: clear tomorrow task's date
  await page.getByRole("button", { name: "E2E Tomorrow" }).click();
  const detailDateInput = page.locator(".task-row-detail").getByLabel("Due date");
  await detailDateInput.fill("");

  // After clearing date, it becomes unscheduled; Overdue remains first
  await expect(taskTitles.nth(0)).toHaveText("E2E Overdue");
});

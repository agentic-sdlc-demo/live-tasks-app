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

test("creates tasks with due dates, verifies urgency sorting, overdue indicator, and date updates", async ({
  page,
  request,
}) => {
  // Create a clean list for this test
  const createRes = await request.post("/api/lists", { data: { name: "Due Date Test List" } });
  expect(createRes.ok()).toBeTruthy();

  await page.goto("/");
  // Switch to the newly created list
  const switcher = page.getByRole("combobox");
  await switcher.click();
  await page.getByRole("option", { name: "Due Date Test List" }).click();
  await expect(switcher).toContainText("Due Date Test List");

  // Create unscheduled task
  const titleInput = page.getByLabel("New task title");
  const dateInput = page.getByLabel("Task due date");

  await titleInput.fill("Unscheduled Task");
  await page.getByRole("button", { name: "Add task" }).click();
  await expect(page.getByText("Unscheduled Task")).toBeVisible();

  // Create task due in the past (overdue)
  await titleInput.fill("Overdue Task");
  await dateInput.fill("2020-01-01");
  await page.getByRole("button", { name: "Add task" }).click();
  await expect(page.getByText("Overdue Task")).toBeVisible();

  // Create task due in the future
  await titleInput.fill("Future Task");
  await dateInput.fill("2099-12-31");
  await page.getByRole("button", { name: "Add task" }).click();
  await expect(page.getByText("Future Task")).toBeVisible();

  // Verify overdue indicator is present on Overdue Task
  const overdueBadge = page.locator(".due-badge.overdue");
  await expect(overdueBadge).toBeVisible();
  await expect(overdueBadge).toHaveText("2020-01-01");

  // Verify ordering: Overdue (2020) should appear before Future (2099) before Unscheduled
  const openSection = page.getByRole("heading", { name: /^Open/ }).locator("..");
  const taskRows = openSection.locator(".task-title");
  await expect(taskRows.nth(0)).toHaveText("Overdue Task");
  await expect(taskRows.nth(1)).toHaveText("Future Task");
  await expect(taskRows.nth(2)).toHaveText("Unscheduled Task");

  // Clear due date from Overdue Task via details
  await page.getByRole("button", { name: "Overdue Task" }).click();
  const detailDateInput = openSection.getByLabel("Due date");
  await detailDateInput.fill("");
  // After clearing, Overdue Task becomes unscheduled, so Future Task is now first
  await expect(taskRows.nth(0)).toHaveText("Future Task");
});

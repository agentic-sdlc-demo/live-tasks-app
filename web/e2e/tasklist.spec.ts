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

test("creates tasks with due dates, sorts by urgency, highlights overdue badge, and updates/clears dates", async ({
  page,
  request,
}) => {
  const createRes = await request.post("/api/lists", { data: { name: "Urgency E2E" } });
  expect(createRes.ok()).toBeTruthy();

  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, "0")}-${String(yesterday.getDate()).padStart(2, "0")}`;

  const nextWeek = new Date();
  nextWeek.setDate(nextWeek.getDate() + 7);
  const nextWeekStr = `${nextWeek.getFullYear()}-${String(nextWeek.getMonth() + 1).padStart(2, "0")}-${String(nextWeek.getDate()).padStart(2, "0")}`;

  await page.goto("/");
  await page.getByRole("combobox").click();
  await page.getByRole("option", { name: "Urgency E2E" }).click();

  const titleInput = page.getByLabel("New task title");
  const dateInput = page.getByLabel("Task due date");
  const addButton = page.getByRole("button", { name: "Add task" });

  // 1. Add unscheduled task
  await titleInput.fill("Unscheduled task");
  await addButton.click();
  await expect(page.getByText("Unscheduled task")).toBeVisible();

  // 2. Add task due next week
  await titleInput.fill("Future task");
  await dateInput.fill(nextWeekStr);
  await addButton.click();
  await expect(page.getByText("Future task")).toBeVisible();

  // 3. Add overdue task
  await titleInput.fill("Overdue task");
  await dateInput.fill(yesterdayStr);
  await addButton.click();
  await expect(page.getByText("Overdue task")).toBeVisible();

  // 4. Verify urgency order: Overdue task -> Future task -> Unscheduled task
  const openTitles = page.locator("section .task-title");
  await expect(openTitles).toHaveText(["Overdue task", "Future task", "Unscheduled task"]);

  // 5. Verify overdue badge renders with overdue class
  const overdueBadge = page.locator(".due-badge.overdue", { hasText: yesterdayStr });
  await expect(overdueBadge).toBeVisible();

  // 6. Expand overdue task and clear its due date
  await page.getByRole("button", { name: "Overdue task" }).click();
  await page.getByLabel("Due date").fill("");
  await expect(overdueBadge).toHaveCount(0);

  // 7. Future task now comes first since Overdue task is unscheduled
  await expect(openTitles.first()).toHaveText("Future task");
});

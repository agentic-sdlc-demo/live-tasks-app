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

test("creates tasks with due dates, verifies urgency sorting, overdue indicator, and clearing due date (LIVE-3, LIVE-4, LIVE-6)", async ({
  page,
}) => {
  await page.goto("/");

  const today = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");

  const pastDate = new Date();
  pastDate.setDate(pastDate.getDate() - 3);
  const pastStr = `${pastDate.getFullYear()}-${pad(pastDate.getMonth() + 1)}-${pad(pastDate.getDate())}`;

  const futureDate = new Date();
  futureDate.setDate(futureDate.getDate() + 5);
  const futureStr = `${futureDate.getFullYear()}-${pad(futureDate.getMonth() + 1)}-${pad(futureDate.getDate())}`;

  const titleInput = page.getByLabel("New task title");
  const dateInput = page.getByLabel("Task due date");

  // 1. Create unscheduled task
  await titleInput.fill("Unscheduled Task");
  await page.getByRole("button", { name: "Add task" }).click();
  await expect(page.getByText("Unscheduled Task")).toBeVisible();

  // 2. Create future task with date
  await titleInput.fill("Future Task");
  await dateInput.fill(futureStr);
  await page.getByRole("button", { name: "Add task" }).click();
  await expect(page.getByText("Future Task")).toBeVisible();

  // 3. Create overdue task with date
  await titleInput.fill("Overdue Task");
  await dateInput.fill(pastStr);
  await page.getByRole("button", { name: "Add task" }).click();
  await expect(page.getByText("Overdue Task")).toBeVisible();

  // 4. Verify overdue indicator
  const overdueBadge = page.locator(".due-badge.overdue");
  await expect(overdueBadge).toBeVisible();
  await expect(overdueBadge).toContainText(pastStr);

  // 5. Verify urgency ordering: Overdue -> Future -> Unscheduled
  const openSection = page.getByRole("heading", { name: /^Open/ }).locator("..");
  const taskTitles = openSection.locator(".task-title");
  await expect(taskTitles.nth(0)).toHaveText("Overdue Task");
  await expect(taskTitles.nth(1)).toHaveText("Future Task");
  await expect(taskTitles.nth(2)).toHaveText("Unscheduled Task");

  // 6. Clear due date in task details
  await page.getByRole("button", { name: "Future Task" }).click();
  const detailDateInput = page.locator(".task-row-detail input[type='date']");
  await detailDateInput.fill("");
  await page.keyboard.press("Tab");

  // Verify badge is removed once cleared
  await expect(page.locator(".task-row").filter({ hasText: "Future Task" }).locator(".due-badge")).toHaveCount(0);
});

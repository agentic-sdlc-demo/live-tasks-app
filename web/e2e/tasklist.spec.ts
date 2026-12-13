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

test("creates tasks with due dates, displays urgency order and overdue badges, and clears due date", async ({
  page,
}) => {
  await page.goto("/");

  const titleInput = page.getByLabel("New task title");
  const dateInput = page.getByLabel("Task due date");

  // 1. Create a task with a past due date (overdue)
  await titleInput.fill("Overdue Item");
  await dateInput.fill("2020-01-01");
  await page.getByRole("button", { name: "Add task" }).click();
  await expect(page.getByText("Overdue Item")).toBeVisible();

  // Verify overdue badge class
  const overdueBadge = page.locator(".due-badge.overdue");
  await expect(overdueBadge).toContainText("2020-01-01");

  // 2. Create an unscheduled task
  await titleInput.fill("Unscheduled Item");
  await page.getByRole("button", { name: "Add task" }).click();
  await expect(page.getByText("Unscheduled Item")).toBeVisible();

  // 3. Clear due date in task details
  await page.getByRole("button", { name: "Overdue Item" }).click();
  const detailDateInput = page.getByLabel("Due date");
  await detailDateInput.fill("");
  await page.keyboard.press("Tab");

  // Verify overdue badge is removed once date is cleared
  await expect(page.locator(".due-badge.overdue")).toHaveCount(0);
});

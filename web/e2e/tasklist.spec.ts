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

test("captures due dates, orders open tasks by urgency, highlights overdue tasks, and updates/clears dates", async ({
  page,
  request,
}) => {
  const formatLocalOffset = (days: number) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  };

  const yesterday = formatLocalOffset(-1);
  const tomorrow = formatLocalOffset(1);

  const listRes = await request.post("/api/lists", { data: { name: "Deadlines E2E" } });
  expect(listRes.ok()).toBeTruthy();

  await page.goto("/");
  await page.getByRole("combobox").click();
  await page.getByRole("option", { name: "Deadlines E2E" }).click();

  const titleInput = page.getByLabel("New task title");
  const dueInput = page.getByLabel("Task due date");
  const addButton = page.getByRole("button", { name: "Add task" });

  // Create unscheduled task first
  await titleInput.fill("Unscheduled task");
  await addButton.click();
  await expect(page.getByText("Unscheduled task")).toBeVisible();

  // Create future task
  await titleInput.fill("Future task");
  await dueInput.fill(tomorrow);
  await addButton.click();
  await expect(page.getByText("Future task")).toBeVisible();

  // Create overdue task
  await titleInput.fill("Overdue task");
  await dueInput.fill(yesterday);
  await addButton.click();
  await expect(page.getByText("Overdue task")).toBeVisible();

  // Verify urgency ordering: Overdue task -> Future task -> Unscheduled task
  const openItems = page.locator("section").filter({ hasText: /^Open/ }).locator("li");
  await expect(openItems.nth(0)).toContainText("Overdue task");
  await expect(openItems.nth(1)).toContainText("Future task");
  await expect(openItems.nth(2)).toContainText("Unscheduled task");

  // Verify overdue badge styling
  await expect(openItems.nth(0).locator(".due-badge.overdue")).toHaveText(yesterday);

  // Expand Overdue task and clear its due date
  await page.getByRole("button", { name: "Overdue task" }).click();
  const detailDueInput = openItems.nth(0).getByLabel("Due date");
  await detailDueInput.fill("");

  // After clearing due date, Future task becomes first and Overdue task badge is removed
  await expect(openItems.nth(0)).toContainText("Future task");
  const clearedRow = openItems.filter({ hasText: "Overdue task" });
  await expect(clearedRow.locator(".due-badge")).toHaveCount(0);
});

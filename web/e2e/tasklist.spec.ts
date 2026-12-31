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

test("creates tasks with due dates, sorts open tasks by urgency, highlights overdue, and clears dates", async ({
  page,
  request,
}) => {
  const listName = `Deadlines ${Date.now()}`;
  const createRes = await request.post("/api/lists", { data: { name: listName } });
  expect(createRes.ok()).toBeTruthy();

  function formatLocalOffset(days: number): string {
    const d = new Date();
    d.setDate(d.getDate() + days);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  const yesterday = formatLocalOffset(-1);
  const nextWeek = formatLocalOffset(7);

  await page.goto("/");

  // Switch to the isolated list
  await page.getByRole("combobox").click();
  await page.getByRole("option", { name: listName }).click();
  await expect(page.getByRole("combobox")).toContainText(listName);

  const titleInput = page.getByLabel("New task title");
  const dateInput = page.getByLabel("Task due date");
  const addButton = page.getByRole("button", { name: "Add task" });

  // 1. Create an unscheduled task
  await titleInput.fill("Unscheduled errand");
  await addButton.click();
  await expect(page.getByText("Unscheduled errand")).toBeVisible();

  // 2. Create a future task
  await titleInput.fill("Next week report");
  await dateInput.fill(nextWeek);
  await addButton.click();
  await expect(page.getByText("Next week report")).toBeVisible();

  // 3. Create an overdue task
  await titleInput.fill("Past due invoice");
  await dateInput.fill(yesterday);
  await addButton.click();
  await expect(page.getByText("Past due invoice")).toBeVisible();

  // Verify urgency ordering: overdue -> future -> unscheduled
  const openTitles = page.locator("section ul li .task-title");
  await expect(openTitles).toHaveText(["Past due invoice", "Next week report", "Unscheduled errand"]);

  // Verify overdue badge styling
  const overdueBadge = page.locator("section ul li").first().locator(".due-badge.overdue");
  await expect(overdueBadge).toHaveText(yesterday);

  // 4. Clear the overdue task's due date and verify it moves after scheduled tasks
  await page.getByRole("button", { name: "Past due invoice" }).click();
  const detailDateInput = page.getByLabel("Due date");
  await detailDateInput.fill("");
  await expect(page.locator("section ul li .task-title").first()).toHaveText("Next week report");
});

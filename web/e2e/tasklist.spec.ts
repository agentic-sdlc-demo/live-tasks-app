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

test("creates tasks with due dates, sorts by urgency, highlights overdue, and updates/clears dates", async ({
  page,
  request,
}) => {
  const createRes = await request.post("/api/lists", { data: { name: "Deadlines List" } });
  expect(createRes.ok()).toBeTruthy();

  await page.goto("/");
  await page.getByRole("combobox").click();
  await page.getByRole("option", { name: "Deadlines List" }).click();

  const titleInput = page.getByLabel("New task title");
  const dateInput = page.getByLabel("Task due date");
  const addButton = page.getByRole("button", { name: "Add task" });

  // 1. Add unscheduled task
  await titleInput.fill("Unscheduled errand");
  await addButton.click();
  await expect(page.getByText("Unscheduled errand")).toBeVisible();

  // 2. Add future task
  await titleInput.fill("Future milestone");
  await dateInput.fill("2099-12-31");
  await addButton.click();
  await expect(page.getByText("Future milestone")).toBeVisible();

  // 3. Add overdue task
  await titleInput.fill("Overdue filing");
  await dateInput.fill("2020-01-15");
  await addButton.click();
  await expect(page.getByText("Overdue filing")).toBeVisible();

  // 4. Verify urgency order: Overdue filing -> Future milestone -> Unscheduled errand
  const openItems = page.locator("section ul li.task-row");
  await expect(openItems).toHaveCount(3);
  await expect(openItems.nth(0)).toContainText("Overdue filing");
  await expect(openItems.nth(1)).toContainText("Future milestone");
  await expect(openItems.nth(2)).toContainText("Unscheduled errand");

  // 5. Verify overdue badge class on Overdue filing
  await expect(openItems.nth(0).locator(".due-badge.overdue")).toHaveText("2020-01-15");

  // 6. Expand Future milestone, update date to an earlier date, then clear it
  await page.getByRole("button", { name: "Future milestone" }).click();
  const detailDateInput = page.locator(".task-row-detail input[type='date']");
  await detailDateInput.fill("2099-06-01");
  await expect(page.getByText("2099-06-01")).toBeVisible();

  await detailDateInput.fill("");
  await expect(page.getByText("2099-06-01")).toHaveCount(0);

  // 7. Reload and confirm cleared date persists
  await page.reload();
  await expect(page.getByText("Future milestone")).toBeVisible();
  await expect(page.getByText("2099-06-01")).toHaveCount(0);
});

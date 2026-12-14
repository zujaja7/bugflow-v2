import { test, expect, type Page } from "@playwright/test";
import { BugPage } from "./Pages/BugPage";
test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test("create a bug", async ({ page }) => {
  const bugPage = new BugPage(page);
  await bugPage.openNewBugModal();
  await bugPage.fillBugForm();
  await bugPage.saveBug();
  await expect(page.getByText("Test Bug").first()).toBeVisible({
    timeout: 10000,
  });
});

test("validation", async ({ page }) => {
  const bugPage = new BugPage(page);
  await bugPage.openNewBugModal();
  await bugPage.saveBug();
  await expect(page.getByText("* Title is required")).toBeVisible();
});

test("delete a bug", async ({ page }) => {
  const bugPage = new BugPage(page);
  await bugPage.openNewBugModal();
  await bugPage.fillBugForm();
  await bugPage.saveBug();
  await bugPage.deleteBug();
  await expect(page.getByText("Test Bug")).not.toBeVisible();
});

test("edit a bug", async ({ page }) => {
  const bugPage = new BugPage(page);
  await bugPage.openNewBugModal();
  await bugPage.fillBugForm("Test Bug");
  await bugPage.saveBug();
  await bugPage.editBug("Test2 Bug");
  await bugPage.updateBug();
  await expect(page.getByText("Test2 Bug")).toBeVisible();
  await expect(page.getByText("Test Bug")).not.toBeVisible();
});

test("search a bug", async ({ page }) => {
  const bugPage = new BugPage(page);
  await bugPage.openNewBugModal();
  await bugPage.fillBugForm(
    "Bug 1",
    "My new bug description",
    "Medium",
    "P2",
    "Open",
    "2 hrs",
  );
  await bugPage.saveBug();
  await bugPage.openNewBugModal();
  await bugPage.fillBugForm(
    "Bug 2",
    "My new bug description",
    "Medium",
    "P2",
    "Open",
    "2 hrs",
  );
  await bugPage.saveBug();
  await bugPage.searchBugs("Bug 2");
  await expect(page.getByText("Bug 2")).toBeVisible();
  await expect(page.getByText("Bug 1")).not.toBeVisible();
});

test("filter bugs by severity and status", async ({ page }) => {
  const bugPage = new BugPage(page);
  await bugPage.openNewBugModal();
  await bugPage.fillBugForm(
    "High open bug",
    "Visible after filtering",
    "High",
    "P1",
    "Open",
    "1 hr",
  );
  await bugPage.saveBug();

  await bugPage.openNewBugModal();
  await bugPage.fillBugForm(
    "Low fixed bug",
    "Should be hidden",
    "Low",
    "P4",
    "Fixed",
    "2 hrs",
  );
  await bugPage.saveBug();

  await bugPage.filterBugs("High", "Open");

  await expect(page.getByText("High open bug")).toBeVisible();
  await expect(page.getByText("Low fixed bug")).not.toBeVisible();
});

test("reset filters shows all bugs again", async ({ page }) => {
  const bugPage = new BugPage(page);
  await bugPage.openNewBugModal();
  await bugPage.fillBugForm(
    "High bug",
    "Description",
    "High",
    "P1",
    "Open",
    "1 hr",
  );
  await bugPage.saveBug();
  await bugPage.openNewBugModal();
  await bugPage.fillBugForm(
    "Low bug",
    "Description",
    "Low",
    "P4",
    "Fixed",
    "2 hrs",
  );
  await bugPage.saveBug();

  await bugPage.filterBugs("High", "Open");

  await expect(page.getByText("High bug")).toBeVisible();
  await expect(page.getByText("Low bug")).not.toBeVisible();

  await bugPage.resetFilters();

  await expect(page.getByText("High bug")).toBeVisible();
  await expect(page.getByText("Low bug")).toBeVisible();
});

test("shows empty state when no bugs match search", async ({ page }) => {
  const bugPage = new BugPage(page);
  await bugPage.openNewBugModal();
  await bugPage.fillBugForm(
    "Login bug",
    "Description",
    "High",
    "P1",
    "Open",
    "1 hr",
  );
  await bugPage.saveBug();

  await bugPage.searchBugs("Weird bug");

  await expect(page.getByText("No results found")).toBeVisible();
});

test("import agent bug files", async ({ page }) => {
  const bugPage = new BugPage(page);
  const agentBug = (id: number, title: string, bugStatus = "New") => ({
    id,
    bugTitle: title,
    bugDescription: `Steps to reproduce:\n1. ${title}`,
    bugSeverity: "Medium",
    bugPriority: "",
    bugStatus,
    bugEstimate: "",
    createdAt: 1765690000000,
    updatedAt: 1765690000000,
  });

  await bugPage.openNewBugModal();
  await bugPage.fillBugForm("Manual bug", "Made by hand", "High", "P1", "Open");
  await bugPage.saveBug();

  await expect(page.getByRole("button", { name: "Import" })).toBeVisible();
  await bugPage.importBugFiles([
    { name: "first.json", bug: agentBug(111, "Imported bug one") },
    { name: "second.json", bug: agentBug(222, "Imported bug two", "Open") },
  ]);

  await expect(page.getByRole("status")).toHaveText(/Added 2 bugs\./);
  const cards = page.locator(".issue-card");
  await expect(cards).toHaveCount(3);
  for (const title of ["Imported bug one", "Imported bug two"]) {
    await expect(
      cards.filter({ hasText: title }).locator(".badge.status-new"),
    ).toBeVisible();
  }

  // Importing the same file again adds nothing.
  await bugPage.importBugFiles([
    { name: "first.json", bug: agentBug(111, "Imported bug one") },
  ]);
  await expect(page.getByRole("status")).toHaveText(
    /Added 0 bugs, skipped 1 \(1 already in the list\)\./,
  );
  await expect(cards).toHaveCount(3);

  // The existing bug is untouched.
  const manual = cards.filter({ hasText: "Manual bug" });
  await expect(manual.locator(".badge.status-open")).toBeVisible();
  await expect(manual.locator(".badge.severity-high")).toBeVisible();
});

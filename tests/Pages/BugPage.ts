import { type Page } from "@playwright/test";

export class BugPage {
  constructor(private page: Page) {}

  async openNewBugModal() {
    await this.page.getByRole("button", { name: "+ New Bug" }).click();
  }

  async fillBugForm(
    title = "Test Bug",
    description = "Test description",
    severity = "High",
    priority = "P1",
    status = "New",
    estimate = "1 hr",
  ) {
    await this.page.getByPlaceholder("Enter your Bug title").fill(title);
    await this.page
      .getByPlaceholder("Enter your Bug Description")
      .fill(description);
    await this.page.locator("#modal-severity").selectOption(severity);
    await this.page.locator("#modal-priority").selectOption(priority);
    await this.page.locator("#modal-status").selectOption(status);
    await this.page.locator("#modal-estimate").selectOption(estimate);
  }

  async saveBug() {
    await this.page.getByRole("button", { name: "Save Bug" }).click();
  }

  async updateBug() {
    await this.page.getByRole("button", { name: "Update Bug" }).click();
  }

  async editBug(editTitle = "Test2 Bug") {
    await this.page.getByLabel("Edit bug").click();
    await this.page.getByPlaceholder("Enter your Bug title").clear();
    await this.page.getByPlaceholder("Enter your Bug title").fill(editTitle);
  }

  async deleteBug() {
    await this.page.getByLabel("Delete bug").click();
  }

  async searchBugs(title = "bug") {
    await this.page.getByPlaceholder("Search issues...").fill(title);
  }

  async filterBugs(severity = "High", status = "New") {
    await this.page.locator("#severity").selectOption(severity);
    await this.page.locator("#status").selectOption(status);
  }

  async importBugFiles(files: { name: string; bug: object }[]) {
    await this.page.getByLabel("Import bug files").setInputFiles(
      files.map((file) => ({
        name: file.name,
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(file.bug)),
      })),
    );
  }

  async resetFilters() {
    await this.page.getByRole("button", { name: "Reset filters" }).click();
  }
}

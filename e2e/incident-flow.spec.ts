import { expect, test } from "@playwright/test";

test("creates, persists, and deletes an incident through the UI", async ({ page }) => {
  const intersection = `E2E & Pine ${Date.now()}`;
  await page.goto("/");
  await page.getByRole("button", { name: /Report incident/ }).click();
  await page.getByLabel("Intersection").fill(intersection);
  await page.getByLabel("Description").fill("End-to-end verification of the incident workflow.");
  await page.locator(".incident-form").getByLabel("Severity").selectOption("Medium");
  await page.getByRole("button", { name: "Create incident" }).click();
  await expect(page.getByRole("heading", { name: intersection })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("heading", { name: intersection })).toBeVisible();

  const incident = page.locator(".incident-card").filter({ has: page.getByRole("heading", { name: intersection }) });
  await incident.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("group", { name: `Confirm delete ${intersection}` }).getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("heading", { name: intersection })).not.toBeVisible();
});

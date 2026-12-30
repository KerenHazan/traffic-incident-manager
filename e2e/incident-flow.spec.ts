import { expect, test, type Page } from "@playwright/test";

let createdIncidentId: string | null = null;
let incidentWasDeleted = false;

async function waitForIncidentRefresh(page: Page) {
  const refreshing = page.getByText("Updating incident list...");
  await expect(refreshing).toBeVisible();
  await expect(refreshing).toBeHidden();
}

test.afterEach(async ({ request }) => {
  if (createdIncidentId && !incidentWasDeleted) {
    const response = await request.delete(`/api/incidents/${createdIncidentId}`);
    expect([204, 404]).toContain(response.status());
  }
  createdIncidentId = null;
  incidentWasDeleted = false;
});

test("creates, persists, and deletes an incident through the UI", async ({ page }) => {
  const intersection = `E2E & Pine ${Date.now()}`;
  await page.goto("/");

  const unresolvedCount = page.getByRole("region", { name: "Incident summary" }).locator("strong");
  await expect(unresolvedCount).not.toHaveText("—");
  const initialUnresolvedCount = Number(await unresolvedCount.innerText());

  await page.getByRole("button", { name: /Report incident/ }).click();
  await page.getByLabel("Intersection").fill(intersection);
  await page.getByLabel("Description").fill("End-to-end verification of the incident workflow.");
  await page.locator(".incident-form").getByLabel("Severity").selectOption("High");
  const createResponse = page.waitForResponse((response) =>
    response.request().method() === "POST" && new URL(response.url()).pathname === "/api/incidents"
  );
  await page.getByRole("button", { name: "Create incident" }).click();
  const createdIncident = await (await createResponse).json() as { id: string };
  createdIncidentId = createdIncident.id;
  await expect(page.getByRole("heading", { name: intersection })).toBeVisible();
  await expect(unresolvedCount).toHaveText(String(initialUnresolvedCount + 1));

  const incident = page.locator(".incident-card").filter({ has: page.getByRole("heading", { name: intersection }) });
  await incident.getByLabel(`Status for ${intersection}`).selectOption("Resolved");
  await expect(unresolvedCount).toHaveText(String(initialUnresolvedCount));

  await page.getByLabel("Filter by severity").selectOption("Low");
  await waitForIncidentRefresh(page);
  await expect(page.getByRole("heading", { name: intersection })).not.toBeVisible();
  await page.getByLabel("Filter by severity").selectOption("High");
  await waitForIncidentRefresh(page);
  await expect(page.getByRole("heading", { name: intersection })).toBeVisible();
  await page.getByLabel("Filter by status").selectOption("Open");
  await waitForIncidentRefresh(page);
  await expect(page.getByRole("heading", { name: intersection })).not.toBeVisible();
  await page.getByLabel("Filter by status").selectOption("Resolved");
  await waitForIncidentRefresh(page);
  await expect(page.getByRole("heading", { name: intersection })).toBeVisible();

  await incident.getByRole("button", { name: "Edit" }).click();
  const updatedDescription = "Verified signal failure and response status.";
  await page.getByLabel("Description").fill(updatedDescription);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(incident.getByText(updatedDescription)).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  const mobileDocumentWidth = await page.locator("html").evaluate((element) => element.scrollWidth);
  expect(mobileDocumentWidth).toBeLessThanOrEqual(390);
  await page.setViewportSize({ width: 1280, height: 900 });

  await page.reload();
  await expect(page.getByRole("heading", { name: intersection })).toBeVisible();
  await expect(page.getByText(updatedDescription)).toBeVisible();

  const persistedIncident = page.locator(".incident-card").filter({ has: page.getByRole("heading", { name: intersection }) });
  await persistedIncident.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("group", { name: `Confirm delete ${intersection}` }).getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("heading", { name: intersection })).not.toBeVisible();
  incidentWasDeleted = true;
});

import { expect, test } from "@playwright/test";

test("renders the Nuxt application", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("body")).toBeVisible();
});

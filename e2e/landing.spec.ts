import { expect, test } from "@playwright/test";

test("la landing carga en español", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "es-MX");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

import { test, expect } from "@playwright/test";
import { skipIntro } from "./helpers";

test.beforeEach(async ({ page }) => skipIntro(page));

test("mobile home fits the screen and works with touch", async ({ page }) => {
	await page.goto("/");
	await expect(page.getByPlaceholder("Search the web or enter a URL")).toBeVisible();
	const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
	expect(overflow).toBeLessThanOrEqual(0);
	await page.getByRole("link", { name: "GitHub" }).tap();
	await expect(page.getByRole("tab", { name: /GitHub/ })).toBeVisible({ timeout: 30_000 });
	await page.screenshot({ path: "test-results/mobile-wikipedia.png" });
});

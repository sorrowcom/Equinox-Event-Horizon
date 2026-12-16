import { test, expect } from "@playwright/test";
import { statSync } from "node:fs";
import { omnibox, skipIntro } from "./helpers";

// Uses the public internet, like the other proxy tests: a 10 MB file from python.org.
const FILE = "https://www.python.org/ftp/python/3.13.1/python-3.13.1-embed-amd64.zip";

test("a file opened in a tab downloads with its real name and shows in the download manager", async ({ page }) => {
	test.setTimeout(90_000);
	await skipIntro(page);
	await page.goto("/");
	const dl = page.waitForEvent("download", { timeout: 60_000 });
	await omnibox(page).fill(FILE);
	await omnibox(page).press("Enter");
	const d = await dl;
	expect(d.suggestedFilename()).toBe("python-3.13.1-embed-amd64.zip");
	expect(await d.failure()).toBeNull();
	expect(statSync((await d.path())!).size).toBeGreaterThan(5_000_000);
	// The tab that only held the file shows the download instead of a blank page.
	await expect(page.getByRole("heading", { name: "python-3.13.1-embed-amd64.zip" })).toBeVisible();
	await expect(page.getByRole("status").filter({ hasText: /saved to your browser's downloads folder/ })).toBeVisible({ timeout: 30_000 });
	await page.getByRole("button", { name: "Show all downloads" }).click();
	await expect(page.getByRole("dialog").getByText("python-3.13.1-embed-amd64.zip")).toBeVisible();
});

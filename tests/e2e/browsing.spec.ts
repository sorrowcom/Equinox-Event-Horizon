import { test, expect } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import { skipIntro, omnibox, pressUntil } from "./helpers";

// Answers the browser's "share this tab" prompt, which a person would click.
test.use({ launchOptions: { args: ["--use-fake-ui-for-media-stream"] } });
test.beforeEach(async ({ page }) => skipIntro(page));

test("bookmarks: folders, move, rename and delete with undo", async ({ page }) => {
	await page.addInitScript(() => {
		const raw = JSON.parse(localStorage.getItem("equinox:v1")!);
		if (raw.state.bookmarks) return;
		raw.state.bookmarks = [
			{ id: "a", url: "https://example.com/", title: "Example", folder: "Bookmarks bar", createdAt: 1 },
			{ id: "b", url: "https://example.org/", title: "Example org", folder: "Bookmarks bar", createdAt: 2 },
		];
		localStorage.setItem("equinox:v1", JSON.stringify(raw));
	});
	await page.goto("/");
	await pressUntil(page, "Alt+b", page.getByRole("dialog", { name: "Bookmarks" }));
	const d = page.getByRole("dialog", { name: "Bookmarks" });
	const folders = d.getByRole("navigation", { name: "Bookmark folders" });
	await d.getByLabel("New folder name").fill("Reading");
	await d.getByRole("button", { name: "Create folder" }).click();
	// A new folder stays even while it's empty.
	await expect(folders.getByRole("button", { name: /Reading/ })).toHaveAttribute("aria-pressed", "true");
	await expect(d.getByText("Reading is empty.", { exact: false })).toBeVisible();
	await folders.getByRole("button", { name: /All bookmarks/ }).click();
	await d.getByLabel("Folder for Example org").selectOption("Reading");
	await folders.getByRole("button", { name: /Reading/ }).click();
	await expect(d.getByLabel(/^Name of bookmark/)).toHaveCount(1);
	// Rename the folder; the bookmark goes with it.
	await d.getByRole("button", { name: "Rename", exact: true }).click();
	await d.getByLabel("New name for Reading").fill("Later");
	await page.keyboard.press("Enter");
	await expect(folders.getByRole("button", { name: /Later\s*1/ })).toBeVisible();
	// Delete the folder, then undo.
	await d.getByRole("button", { name: "Delete folder" }).click();
	await expect(folders.getByRole("button", { name: /Later/ })).toHaveCount(0);
	await page.getByRole("button", { name: "Undo" }).click();
	await expect(folders.getByRole("button", { name: /Later\s*1/ })).toBeVisible();
	// Delete one bookmark, then undo.
	await folders.getByRole("button", { name: /All bookmarks/ }).click();
	await d.getByRole("button", { name: "Delete Example", exact: true }).click();
	await expect(d.getByLabel(/^Name of bookmark/)).toHaveCount(1);
	await page.getByRole("button", { name: "Undo" }).click();
	await expect(d.getByLabel(/^Name of bookmark/)).toHaveCount(2);
});

test("screenshot: captures the page area through the browser's share prompt", async ({ page }) => {
	await page.goto("/");
	await omnibox(page).fill("https://example.com");
	await page.keyboard.press("Enter");
	await expect(page.getByRole("tab", { name: /Example Domain/ })).toBeVisible({ timeout: 30_000 });
	const box = (await page.locator("iframe.eqx-frame:visible").first().boundingBox())!;
	const download = page.waitForEvent("download");
	await page.keyboard.press("Control+k");
	await page.keyboard.type("Take a screenshot of the page");
	await page.keyboard.press("Enter");
	await expect(page.getByText(/^Saved example\.com-[\d-]+\.png$/)).toBeVisible();
	const file = await (await download).path();
	const png = readFileSync(file);
	if (process.env.SHIRASAYA_SHOT_COPY) writeFileSync(process.env.SHIRASAYA_SHOT_COPY, png);
	expect(png.subarray(1, 4).toString()).toBe("PNG");
	// Cropped to the page area, not the whole tab.
	const [w, h] = [png.readUInt32BE(16), png.readUInt32BE(20)];
	expect(Math.abs(w - box.width)).toBeLessThan(4);
	expect(Math.abs(h - box.height)).toBeLessThan(4);
});

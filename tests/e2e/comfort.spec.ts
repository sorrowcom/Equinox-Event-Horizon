import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { skipIntro, omnibox } from "./helpers";

const html = (page: Page, attr: string) => page.evaluate((a) => document.documentElement.getAttribute(a), attr);
const cssVar = (page: Page, v: string) => page.evaluate((n) => document.documentElement.style.getPropertyValue(n), v);

async function openSettings(page: Page, section: string) {
	await page.keyboard.press("Control+k");
	await page.keyboard.type("Open settings");
	await page.keyboard.press("Enter");
	const d = page.getByRole("dialog", { name: "Settings" });
	await d.getByRole("button", { name: section, exact: true }).click();
	return d;
}

test("first-run setup: pick a look, turn on widgets, larger text", async ({ page }) => {
	await page.addInitScript(() => {
		if (!localStorage.getItem("equinox:v1")) localStorage.setItem("equinox:v1", JSON.stringify({ version: 3, state: { settings: { intro: "never", introSeen: true, lastVersion: "9.9.9" } } }));
	});
	await page.goto("/");
	await expect(page.getByRole("dialog", { name: "Welcome to Shirasaya" })).toBeVisible();
	await page.getByRole("button", { name: "Next" }).click();
	const setup = page.getByRole("dialog", { name: "Set it up" });
	await setup.getByRole("radio", { name: "Sakura Night" }).click();
	await setup.getByRole("switch", { name: "Widgets on the home page" }).click();
	await setup.getByRole("radio", { name: "Larger" }).click();
	await page.getByRole("button", { name: "Next" }).click();
	await page.getByRole("button", { name: "Start browsing" }).click();
	await expect(page.getByRole("complementary", { name: "Widgets" })).toBeVisible();
	expect(await cssVar(page, "--accent-a")).toBe("#f2b8c9");
	expect(await cssVar(page, "--text")).toBe("1.15");
});

test.describe("with setup done", () => {
	test.beforeEach(async ({ page }) => skipIntro(page));

	test("text size, high contrast and data saver", async ({ page }) => {
		let suggests = 0;
		await page.route("**/api/suggest?**", (r) => (suggests++, r.fulfill({ json: ["petal"] })));
		await page.goto("/");
		const d = await openSettings(page, "Accessibility");
		await d.getByRole("slider", { name: "Text size" }).focus();
		await page.keyboard.press("End");
		expect(await cssVar(page, "--text")).toBe("1.5");
		const size = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('[role="dialog"] h2, [role="dialog"] h3')!).fontSize));
		expect(size).toBeGreaterThan(14);
		await d.getByRole("radio", { name: "On" }).first().click();
		expect(await html(page, "data-contrast")).toBe("high");
		expect(await html(page, "data-surface")).toBe("solid");
		await d.getByRole("button", { name: "Performance", exact: true }).click();
		await d.getByRole("radiogroup", { name: "Data saver" }).getByRole("radio", { name: "On" }).click();
		expect(await html(page, "data-saver")).toBe("true");
		await page.keyboard.press("Escape");
		await omnibox(page).fill("petals");
		await page.waitForTimeout(600);
		expect(suggests).toBe(0);
	});

	test("profiles keep their own data; Main keeps what was there", async ({ page }) => {
		await page.goto("/");
		await page.evaluate(() => {
			const raw = JSON.parse(localStorage.getItem("equinox:v1")!);
			raw.state.bookmarks = [{ id: "m", url: "https://example.com/", title: "Main's bookmark", folder: "Bookmarks bar", createdAt: 1 }];
			localStorage.setItem("equinox:v1", JSON.stringify(raw));
		});
		await page.reload();
		const d = await openSettings(page, "Profiles");
		await d.getByLabel("New profile name").fill("Study");
		await d.getByRole("button", { name: "Create and switch" }).click();
		// A new profile starts fresh, so first-run setup shows.
		await expect(page.getByRole("dialog", { name: "Welcome to Shirasaya" })).toBeVisible();
		await page.getByRole("button", { name: "Next" }).click();
		await page.getByRole("button", { name: "Next" }).click();
		await page.getByRole("button", { name: "Start browsing" }).click();
		await page.keyboard.press("Alt+b");
		await expect(page.getByRole("dialog", { name: "Bookmarks" }).getByText(/Press the star in the toolbar/)).toBeVisible();
		await page.keyboard.press("Escape");
		const d2 = await openSettings(page, "Profiles");
		await expect(d2.getByRole("list", { name: "Profiles" }).getByRole("listitem").filter({ hasText: "Study" })).toContainText("In use");
		await d2.getByRole("list", { name: "Profiles" }).getByRole("listitem").filter({ hasText: "Main" }).getByRole("button", { name: "Switch" }).click();
		await page.waitForLoadState();
		await page.keyboard.press("Alt+b");
		await expect(page.getByRole("dialog", { name: "Bookmarks" }).getByLabel("Name of bookmark Main's bookmark")).toBeVisible();
	});

	test("export includes themes and widgets; importing it restores them", async ({ page }) => {
		await page.goto("/");
		await page.getByRole("button", { name: "Widgets" }).click();
		await page.getByRole("complementary", { name: "Widgets" }).getByLabel("Notes", { exact: true }).fill("Keep the edge keen");
		const d = await openSettings(page, "Advanced");
		const download = page.waitForEvent("download");
		await d.getByRole("button", { name: "Export", exact: true }).click();
		const file = await (await download).path();
		const data = JSON.parse(readFileSync(file, "utf8"));
		expect(data.app).toBe("shirasaya");
		expect(data.widgets.notes).toBe("Keep the edge keen");
		await page.evaluate(() => localStorage.removeItem("shirasaya:widgets"));
		await page.reload();
		const d2 = await openSettings(page, "Advanced");
		await d2.locator('input[type="file"]').setInputFiles(file);
		await expect(page.getByText("Settings imported")).toBeVisible();
		await page.keyboard.press("Escape");
		await expect(page.getByRole("complementary", { name: "Widgets" }).getByLabel("Notes", { exact: true })).toHaveValue("Keep the edge keen");
	});

	test("undo brings back a cleared history and a removed shortcut", async ({ page }) => {
		await page.addInitScript(() => {
			const raw = JSON.parse(localStorage.getItem("equinox:v1")!);
			if (raw.state.history) return;
			raw.state.history = [{ url: "https://example.com/", title: "Example Domain", visitedAt: Date.now(), visits: 1 }];
			localStorage.setItem("equinox:v1", JSON.stringify(raw));
		});
		await page.goto("/");
		const d = await openSettings(page, "Privacy & security");
		await d.getByRole("button", { name: "Clear history" }).click();
		expect(await page.evaluate(() => JSON.parse(localStorage.getItem("equinox:v1")!).state.history.length)).toBe(0);
		await page.getByRole("button", { name: "Undo" }).click();
		expect(await page.evaluate(() => JSON.parse(localStorage.getItem("equinox:v1")!).state.history.length)).toBe(1);
		await page.keyboard.press("Escape");
		const tile = page.getByRole("link", { name: "GitHub" });
		await tile.click({ button: "right" });
		await page.getByRole("menuitem", { name: "Remove" }).click();
		await expect(tile).toHaveCount(0);
		await page.getByRole("button", { name: "Undo" }).click();
		await expect(page.getByRole("link", { name: "GitHub" })).toBeVisible();
	});
});

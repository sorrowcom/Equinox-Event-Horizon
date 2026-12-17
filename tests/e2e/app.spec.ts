import { test, expect } from "@playwright/test";
import { skipIntro, omnibox, pressUntil } from "./helpers";

test.beforeEach(async ({ page }) => skipIntro(page));

test("home renders wordmark, search and quick access", async ({ page }) => {
	await page.goto("/");
	await expect(page.getByRole("img", { name: "Equinox" })).toBeVisible();
	await expect(page.getByPlaceholder("Search the web or enter a URL")).toBeVisible();
	await expect(page.getByRole("link", { name: "Wikipedia" })).toBeVisible();
	await expect(page.getByRole("button", { name: /^Connected/ })).toBeVisible();
	await expect(page.getByRole("button", { name: "Customize" })).toBeVisible();
});

test("loads a page through the Scramjet proxy, not a plain iframe", async ({ page }) => {
	await page.goto("/");
	await omnibox(page).fill("https://example.com");
	await page.keyboard.press("Enter");
	await expect(page.getByRole("tab", { name: /Example Domain/ })).toBeVisible({ timeout: 30_000 });
	const src = await page.locator("iframe.eqx-frame").first().getAttribute("src");
	// A plain iframe would point at example.com; a proxied frame points at our own origin.
	expect(src).toContain("/~/sj/");
	expect(src).not.toMatch(/^https?:\/\/example\.com/);
	await expect(omnibox(page)).toHaveValue("https://example.com/");
});

test("tabs: open, switch, close and reopen", async ({ page }) => {
	await page.goto("/");
	await pressUntil(page, "Alt+t", page.getByRole("tablist", { name: "Tabs" }).getByRole("tab").nth(1));
	await expect(page.getByRole("tablist", { name: "Tabs" }).getByRole("tab")).toHaveCount(2);
	await page.keyboard.press("Alt+w");
	await expect(page.getByRole("tablist", { name: "Tabs" }).getByRole("tab")).toHaveCount(1);
	await page.getByRole("button", { name: "New tab", exact: true }).click();
	await expect(page.getByRole("tablist", { name: "Tabs" }).getByRole("tab")).toHaveCount(2);
});

test("private tab is marked and adds nothing to history", async ({ page }) => {
	await page.goto("/");
	await pressUntil(page, "Alt+Shift+P", page.getByText(/Private tab\. History isn't saved/));
	await omnibox(page).fill("https://example.com");
	await page.keyboard.press("Enter");
	await expect(page.getByRole("tab", { name: /Example Domain/ })).toBeVisible({ timeout: 30_000 });
	const history = await page.evaluate(() => JSON.parse(localStorage.getItem("equinox:v1")!).state.history);
	expect(history).toHaveLength(0);
	const savedTabs = await page.evaluate(() => JSON.parse(localStorage.getItem("equinox:v1")!).state.tabs);
	expect(savedTabs.some((t: { private: boolean }) => t.private)).toBe(false);
});

test("settings persist across reloads and reset", async ({ page }) => {
	await page.goto("/");
	const dialog = page.getByRole("dialog", { name: "Settings" });
	await pressUntil(page, "Alt+Comma", dialog);
	await dialog.getByRole("radio", { name: "Mono" }).click();
	await page.reload();
	await expect(page.locator("html")).toHaveAttribute("data-font", "mono");
	await pressUntil(page, "Alt+Comma", dialog);
	await page.getByRole("button", { name: "Reset Interface font" }).click();
	await expect(page.locator("html")).toHaveAttribute("data-font", "geist");
});

test("settings search finds settings across sections", async ({ page }) => {
	await page.goto("/");
	await pressUntil(page, "Alt+Comma", page.getByRole("dialog", { name: "Settings" }));
	await page.getByRole("dialog", { name: "Settings" }).getByLabel("Search settings").first().fill("suspend");
	await expect(page.getByText("Suspend background tabs after")).toBeVisible();
});

test("command palette runs commands", async ({ page }) => {
	await page.goto("/");
	await pressUntil(page, "Control+k", page.getByRole("dialog", { name: "Command palette" }));
	await page.keyboard.type("open history");
	await page.keyboard.press("Enter");
	await expect(page.getByRole("dialog", { name: "History" })).toBeVisible();
});

test("session is restored after reload", async ({ page }) => {
	await page.goto("/");
	await omnibox(page).fill("https://example.com");
	await page.keyboard.press("Enter");
	await expect(page.getByRole("tab", { name: /Example Domain/ })).toBeVisible({ timeout: 30_000 });
	await page.reload();
	await expect(page.getByRole("tab", { name: /Example Domain/ })).toBeVisible();
	await expect(page.getByText(/Restored 1 tab/)).toBeVisible();
});

test("bookmarks: add from toolbar and show in bar", async ({ page }) => {
	await page.goto("/");
	await omnibox(page).fill("https://example.com");
	await page.keyboard.press("Enter");
	await expect(page.getByRole("tab", { name: /Example Domain/ })).toBeVisible({ timeout: 30_000 });
	await page.getByRole("button", { name: "Bookmark this page" }).click();
	await expect(page.getByRole("button", { name: "Example Domain", exact: true })).toBeVisible();
});

test("relay refuses private-network targets from the browser too", async ({ page }) => {
	await page.goto("/");
	await omnibox(page).fill("http://127.0.0.1:8099/api/health");
	await page.keyboard.press("Enter");
	await page.waitForTimeout(6000);
	const frame = page.frames().find((f) => f.url().includes("/~/sj/"));
	const text = frame ? await frame.locator("body").innerText().catch(() => "") : "";
	// The relay must never hand back the server's own health JSON.
	expect(text).not.toContain('"bootId"');
});

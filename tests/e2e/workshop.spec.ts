import { test, expect, type Page } from "@playwright/test";
import { skipIntro } from "./helpers";

test.beforeEach(async ({ page }) => skipIntro(page));

/** A 320×180 PNG of one colour, made in the page, for upload tests that don't depend on the server's wallpapers. */
async function png(page: Page, color: string) {
	const url = await page.evaluate((c) => {
		const cv = document.createElement("canvas");
		cv.width = 320;
		cv.height = 180;
		const x = cv.getContext("2d")!;
		x.fillStyle = c;
		x.fillRect(0, 0, 320, 180);
		return cv.toDataURL("image/png");
	}, color);
	return Buffer.from(url.split(",")[1], "base64");
}

const workshop = (page: Page) => page.getByRole("dialog", { name: "Workshop" });

test("workshop: Customize opens wallpapers; upload, crop and remove your own", async ({ page }) => {
	await page.goto("/");
	await page.getByRole("button", { name: "Customize" }).click();
	await expect(workshop(page)).toBeVisible();
	const chooser = page.waitForEvent("filechooser");
	await workshop(page).getByRole("button", { name: /Add an image or video/ }).click();
	await (await chooser).setFiles({ name: "crimson.png", mimeType: "image/png", buffer: await png(page, "#c0283c") });
	await expect(page.getByText(/crimson\.png is your wallpaper/)).toBeVisible();
	await expect(workshop(page).getByRole("button", { name: /crimson, image, added by you/ })).toHaveAttribute("aria-pressed", "true");
	// Crop: zoom changes the home wallpaper's framing.
	const zoom = workshop(page).getByRole("slider", { name: "Zoom" });
	await zoom.focus();
	for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowRight");
	const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("equinox:v1")!).state.settings.wallpaper);
	expect(saved.zoom).toBeGreaterThan(1);
	// Auto theme reads the red and switches to an unsaved theme with a red accent.
	await workshop(page).getByRole("button", { name: "Make a theme from this wallpaper" }).click();
	await expect(page.getByText(/Made a theme from crimson/)).toBeVisible();
	const accent = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent-a").trim());
	const [r, g, b] = [1, 3, 5].map((i) => parseInt(accent.slice(i, i + 2), 16));
	expect(r).toBeGreaterThan(g);
	expect(r).toBeGreaterThan(b);
	await workshop(page).getByRole("radio", { name: "Wallpapers" }).click();
	await workshop(page).getByRole("button", { name: "Remove crimson" }).click();
	await expect(workshop(page).getByRole("button", { name: /crimson/ })).toHaveCount(0);
});

test("workshop: 15 starter themes, search, favourites, corners and share codes", async ({ page, context }) => {
	await context.grantPermissions(["clipboard-read", "clipboard-write"]);
	await page.goto("/");
	await page.keyboard.press("Control+k");
	await page.keyboard.type("Open the Workshop: themes");
	await page.keyboard.press("Enter");
	const w = workshop(page);
	await expect(w).toBeVisible();
	const themes = w.getByRole("list").first().getByRole("listitem");
	await expect(themes).toHaveCount(15);
	await w.getByPlaceholder("Search themes").fill("sakura");
	await expect(themes).toHaveCount(1);
	await w.getByRole("button", { name: "Sakura Night", exact: true }).click();
	await w.getByRole("button", { name: "Add Sakura Night to favourites" }).click();
	await w.getByPlaceholder("Search themes").fill("");
	await w.getByRole("radio", { name: "Favourites" }).click();
	await expect(themes).toHaveCount(1);
	await w.getByRole("radio", { name: "All", exact: true }).click();
	// Corners follow the theme setting everywhere.
	await w.getByRole("slider", { name: "Corner roundness" }).focus();
	await page.keyboard.press("Home");
	expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--corner").trim())).toBe("0");
	// Share: copy a code, switch away, paste it back.
	await w.getByLabel("Theme name").fill("Petal");
	await w.getByRole("button", { name: "Copy share code" }).click();
	const code = await page.evaluate(() => navigator.clipboard.readText());
	expect(code).toMatch(/^SHR1\.[A-Za-z0-9_-]+$/);
	await w.getByRole("button", { name: "Obsidian", exact: true }).click();
	await w.getByLabel("Theme code").fill(code);
	await w.getByRole("button", { name: "Use code" }).click();
	await expect(page.getByText("Added Petal")).toBeVisible();
	expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--corner").trim())).toBe("0");
	// A damaged code says so instead of applying anything.
	await w.getByLabel("Theme code").fill("SHR1.not-a-real-code");
	await w.getByRole("button", { name: "Use code" }).click();
	await expect(page.getByText(/Couldn't use that code/)).toBeVisible();
});

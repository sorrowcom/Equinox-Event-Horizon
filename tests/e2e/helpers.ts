import { expect, type Locator, type Page } from "@playwright/test";

/** Presses a shortcut until what it opens is visible: on a slow machine the first press can land before the app listens. */
export async function pressUntil(page: Page, key: string, shown: Locator) {
	await expect(async () => {
		await page.keyboard.press(key);
		await expect(shown).toBeVisible({ timeout: 1000 });
	}).toPass({ timeout: 15000 });
}

/** Skip the intro and onboarding so tests start on a ready home page. */
export async function skipIntro(page: Page) {
	await page.addInitScript(() => {
		if (localStorage.getItem("equinox:v1")) return;
		localStorage.setItem("equinox:v1", JSON.stringify({ version: 1, state: { settings: { intro: "never", onboarded: true, introSeen: true, lastVersion: "1.0.0" } } }));
	});
}

export const proxiedFrame = (page: Page) => page.frames().find((f) => f.url().includes("/~/sj/"));

/** The search box the user can see right now: the hero on the home page, the address bar on a site. */
export const omnibox = (page: Page) => page.locator('input[aria-label="Search or enter address"]:visible').first();

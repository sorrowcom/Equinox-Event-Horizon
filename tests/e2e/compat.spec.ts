// Loads every directory site through the real proxy and records what happened.
// Run: npx playwright test --project=compat, then node scripts/compat-merge.js
// "works" here only means the page loaded and rendered content; sign-in, media playback and
// deeper interaction are not covered, and COMPATIBILITY.md says so.
import { test } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { SITES } from "../../web/src/lib/sites";
import { skipIntro, omnibox } from "./helpers";

// COMPAT_URLS=https://a.example,https://b.example tests arbitrary addresses instead of the directory.
// Those results go to compat-results/adhoc, which compat-merge.js does not read.
const adhoc = process.env.COMPAT_URLS?.split(",").map((url) => ({ id: new URL(url).hostname.replace(/^www\./, ""), url }));
const OUT = adhoc ? "compat-results/adhoc" : "compat-results/sites";
mkdirSync(OUT, { recursive: true });

const BOT_CHECK = /unusual traffic|verify (that )?you are (a )?human|are you a robot|complete the captcha|confirm (that )?you are (a )?human|just a moment|attention required|access denied|request blocked|checking your browser|pardon our interruption|unsupported browser|browser is not supported|something went wrong/i;

test.describe.configure({ mode: "parallel" });

const only = process.env.COMPAT_ONLY?.split(",");
const settle = Number(process.env.COMPAT_SETTLE_MS || 10000);
for (const site of adhoc || SITES.filter((s) => !only || only.includes(s.id))) {
	test(site.id, async ({ page }) => {
		test.setTimeout(75_000);
		await skipIntro(page);
		await page.goto("/");
		const t0 = Date.now();
		await omnibox(page).fill(site.url);
		await page.keyboard.press("Enter");

		let status = "blocked";
		let note = "";
		let title = "";
		let finalUrl = "";
		let loadMs = 0;
		try {
			await page.waitForFunction(() => document.querySelector("iframe.eqx-frame")?.getAttribute("src")?.includes("/~/sj/"), null, { timeout: 15_000 });
			const handle = await page.locator("iframe.eqx-frame").first().elementHandle();
			const frame = await handle!.contentFrame();
			await frame!.waitForLoadState("load", { timeout: 35_000 });
			loadMs = Date.now() - t0;
			await page.waitForTimeout(settle); // let client-rendered apps paint
			const info = await frame!.evaluate(() => ({
				title: document.title,
				url: location.href,
				text: (document.body?.innerText || "").slice(0, 4000),
				media: document.querySelectorAll("img,svg,canvas,video,picture").length,
			}));
			title = info.title;
			finalUrl = info.url;
			const bot = info.text.match(BOT_CHECK) || info.title.match(BOT_CHECK);
			if (bot) {
				note = `Showed a bot check or error page ("${bot[0]}")`;
			} else if (info.text.trim().length < 40 && info.media < 3) {
				status = "partial";
				note = "Loaded but rendered little or no content";
			} else {
				status = "works";
				note = "Loaded and rendered; sign-in, playback and interaction not checked";
			}
		} catch (e) {
			note = `Did not finish loading (${String((e as Error).message).split("\n")[0].slice(0, 120)})`;
		}
		await page.screenshot({ path: `${OUT}/${site.id}.png` });
		writeFileSync(`${OUT}/${site.id}.json`, JSON.stringify({ id: site.id, url: site.url, status, note, title, finalUrl, loadMs, testedAt: new Date().toISOString().slice(0, 10) }, null, "\t"));
	});
}

// Usage: node scripts/screens.mjs <outdir> [port] [storageKey]. Every main screen at desktop and phone sizes, each from a fresh profile.
import { chromium } from "playwright";
const [out, port = "8099", key = "equinox:v1"] = process.argv.slice(2);
const base = `http://localhost:${port}/`;
const b = await chromium.launch();
const sizes = { desktop: { viewport: { width: 1440, height: 900 } }, phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } };
const errors = [];
const screens = [["home", null], ["settings", "Open settings"], ["wallpapers", "Open the Workshop: wallpapers"], ["themes", "Open the Workshop: themes"], ["history", "Open history"], ["bookmarks", "Open bookmarks"], ["privacy", "Open Privacy and Security Center"], ["tools", "Open tools"], ["widgets", "click:Widgets"], ["palette", ""], ["proxied", "url"]];
for (const [sz, opts] of Object.entries(sizes)) for (const [name, cmd] of screens) {
	const ctx = await b.newContext(opts);
	const p = await ctx.newPage();
	p.on("pageerror", (e) => errors.push(`${sz}/${name}: ${e.message}`));
	await p.addInitScript((key) => { if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ version: 1, state: { settings: { intro: "never", onboarded: true, introSeen: true, lastVersion: "9.9.9", lite: "off" } } })); }, key);
	await p.goto(base); await p.waitForTimeout(3000);
	if (cmd === "url") { const box = p.locator('input[aria-label="Search or enter address"]:visible').first(); await box.fill("https://example.com"); await box.press("Enter"); await p.waitForTimeout(5000); }
	else if (cmd?.startsWith("click:")) await p.getByRole("button", { name: cmd.slice(6), exact: true }).click();
	else if (cmd !== null) { await p.keyboard.press("Control+k"); await p.waitForTimeout(500); if (cmd) { await p.keyboard.type(cmd); await p.waitForTimeout(400); await p.keyboard.press("Enter"); } }
	await p.waitForTimeout(1000);
	await p.screenshot({ path: `${out}/${sz}-${name}.png` });
	await ctx.close();
}
console.log("errors:", errors);
await b.close();

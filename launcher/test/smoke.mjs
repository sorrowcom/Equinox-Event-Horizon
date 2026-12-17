// Launcher smoke test with Playwright's Electron driver: the server starts on Electron's own Node,
// the UI reflects it, and Stop / Start / Restart / crash recovery behave.
// Run from the repo root: node launcher/test/smoke.mjs [path-to-packaged-exe]
import { _electron as electron } from "@playwright/test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const exe = process.argv[2];
const userData = mkdtempSync(join(tmpdir(), "eqx-launcher-"));
const app = await electron.launch(
	exe
		? { executablePath: resolve(exe), args: [`--user-data-dir=${userData}`] }
		: { executablePath: resolve("launcher/node_modules/electron/dist/electron.exe"), args: [resolve("launcher"), `--user-data-dir=${userData}`] },
);
const win = await app.firstWindow();
const health = async (port) => (await fetch(`http://127.0.0.1:${port}/api/health`).then((r) => r.json()).catch(() => null))?.ok === true;
const state = () => win.locator("#dot").getAttribute("data-s");
const until = async (want, ms = 20000) => {
	const t = Date.now();
	while (Date.now() - t < ms) {
		if ((await state()) === want) return;
		await win.waitForTimeout(250);
	}
	throw new Error(`state stayed ${await state()}, wanted ${want}`);
};
const portNow = async () => Number((await win.locator("#urls code").first().innerText()).split(":").pop());

try {
	await until("running");
	const port = await portNow();
	assert.ok(await health(port), "server answers /api/health");
	await win.waitForTimeout(4500); // two stats polls, so CPU % has a delta
	const metrics = Object.fromEntries(await Promise.all(["mHealth", "mUptime", "mCpu", "mMem", "mConn"].map(async (id) => [id, await win.locator(`#${id}`).innerText()])));
	console.log("running on", port, metrics);
	assert.equal(metrics.mHealth, "Healthy");
	assert.match(metrics.mMem, /MB$/);
	await win.screenshot({ path: "launcher/test/launcher-running.png" });

	await win.click("#toggle"); // stop
	await until("stopped");
	assert.equal(await health(port), false, "server is gone after Stop");
	console.log("stop ok");

	await win.click("#toggle"); // start
	await until("running");
	console.log("start ok");

	const snap = () => win.evaluate(() => window.launcher.snapshot());
	const boot = async () => (await fetch(`http://127.0.0.1:${await portNow()}/api/health`).then((r) => r.json())).bootId;
	const bootBefore = await boot();
	await win.click("#restart");
	await win.waitForTimeout(500);
	await until("running");
	assert.notEqual(await boot(), bootBefore, "restart launched a new server process");
	console.log("restart ok");

	// Crash recovery: kill the server from outside; the launcher should restart it on its own.
	const { pid } = await snap();
	assert.ok(pid, "snapshot reports the server pid");
	const bootCrashed = await boot();
	process.kill(pid);
	await until("crashed", 5000);
	console.log("crash detected:", await win.locator("#stateDetail").innerText());
	await until("running", 15000);
	assert.notEqual(await boot(), bootCrashed);
	console.log("crash recovery ok");

	// Sharing with other devices locks the server behind an access code.
	assert.equal(await win.locator("#accessRow").isHidden(), true, "no code while only this computer can connect");
	await win.check("#lan");
	await win.click("#restart");
	await win.waitForTimeout(500);
	await until("running");
	const code = await win.locator("#accessCode").innerText();
	assert.match(code, /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
	const at = `http://127.0.0.1:${await portNow()}`;
	assert.equal((await fetch(`${at}/api/status`)).status, 401, "locked without the code");
	const unlock = await fetch(`${at}/unlock`, { method: "POST", redirect: "manual", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ code }) });
	assert.equal(unlock.status, 303);
	assert.equal((await fetch(`${at}/api/status`, { headers: { Cookie: unlock.headers.get("set-cookie").split(";")[0] } })).status, 200, "the code unlocks it");
	console.log("access code ok", code.replace(/[A-Z2-9]/g, "*"));
	await win.screenshot({ path: "launcher/test/launcher-after.png" });
	console.log("LAUNCHER SMOKE: PASS");
} catch (e) {
	await win.screenshot({ path: "launcher/test/launcher-failure.png" }).catch(() => {});
	console.error("LAUNCHER SMOKE: FAIL", e);
	process.exitCode = 1;
} finally {
	await app.close();
}

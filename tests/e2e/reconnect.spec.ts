import { test, expect } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import { skipIntro, proxiedFrame, omnibox } from "./helpers";

// Starts its own server so it can idle-time-out and restart it.
const PORT = 8097;
const base = `http://127.0.0.1:${PORT}`;
let srv: ChildProcess | null = null;

async function startServer(env: Record<string, string> = {}) {
	srv = spawn(process.execPath, ["server/index.js"], { env: { ...process.env, PORT: String(PORT), HOST: "127.0.0.1", SHIRASAYA_LOG_LEVEL: "silent", ...env }, stdio: "ignore" });
	for (let i = 0; i < 50; i++) {
		try { if ((await fetch(`${base}/api/health`)).ok) return; } catch {}
		await new Promise((r) => setTimeout(r, 200));
	}
	throw new Error("server did not start");
}
async function stopServer() {
	if (!srv) return;
	const p = new Promise((r) => srv!.once("exit", r));
	srv.kill();
	await p;
	srv = null;
}
test.afterEach(stopServer);

async function visit(page: import("@playwright/test").Page, url: string) {
	await omnibox(page).fill(url);
	await omnibox(page).press("Enter");
	await expect.poll(async () => (await proxiedFrame(page)?.title().catch(() => "")) || "", { timeout: 30_000 }).toMatch(/Example|IANA|Wikipedia/i);
}

test("pages still load after the relay drops an idle connection", async ({ page }) => {
	await startServer({ SHIRASAYA_IDLE_TIMEOUT_MS: "3000" });
	await skipIntro(page);
	await page.goto(base);
	await visit(page, "https://example.com");
	await page.waitForTimeout(6000);
	await visit(page, "https://www.iana.org/help/example-domains");
});

test("pages still load after the server restarts", async ({ page }) => {
	await startServer();
	await skipIntro(page);
	await page.goto(base);
	await visit(page, "https://example.com");
	await stopServer();
	await startServer();
	await visit(page, "https://www.iana.org/help/example-domains");
});

test("explains a blocked relay instead of showing Scramjet's raw error", async ({ page }) => {
	await startServer();
	await skipIntro(page);
	await page.goto(base);
	await page.routeWebSocket(/\/wisp\//, (ws) => ws.close({ code: 1006 }));
	await page.getByPlaceholder(/Search the web/).fill("https://example.com");
	await page.getByPlaceholder(/Search the web/).press("Enter");
	await expect(page.getByRole("alert")).toContainText("relay connection is blocked", { timeout: 20_000 });
});

test("explains a destination the relay refuses", async ({ page }) => {
	await startServer();
	await skipIntro(page);
	await page.goto(base);
	await page.getByPlaceholder(/Search the web/).fill("http://10.255.255.1/");
	await page.getByPlaceholder(/Search the web/).press("Enter");
	await expect(page.getByRole("alert")).toContainText("couldn't connect to 10.255.255.1", { timeout: 20_000 });
});

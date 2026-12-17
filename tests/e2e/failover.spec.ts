import { test, expect, type WebSocketRoute } from "@playwright/test";
import { createShirasayaServer } from "../../server/index.js";
import { omnibox, skipIntro } from "./helpers";

// Starts a second, real Shirasaya relay that allows the test server's origin, adds it as a backup in
// the Connection Center, then cuts the main relay's sockets. The next page must load through the backup.
test("when the relay stops answering, tabs move to a healthy backup relay", async ({ page, baseURL }) => {
	test.setTimeout(90_000);
	const backup = await createShirasayaServer({ host: "127.0.0.1", port: 0, allowedOrigins: [new URL(baseURL!).origin], logLevel: "silent", httpRatePerMin: 100_000 });
	const { port } = await backup.start();
	try {
		const own = baseURL!.replace(/^http/, "ws") + "/wisp/";
		let cut = false;
		const live: WebSocketRoute[] = [];
		await page.routeWebSocket(own, (ws) => (cut ? ws.close({ code: 1011 }) : (ws.connectToServer(), live.push(ws))));
		await skipIntro(page);
		await page.goto("/");
		await page.getByRole("button", { name: "Shirasaya menu" }).click();
		await page.getByText("Connection Center").click();
		const relays = page.getByRole("region", { name: "Relays" });
		await page.getByLabel("Backup relay address").fill(`ws://localhost:${port}/wisp/`);
		await page.getByRole("button", { name: "Add backup relay" }).click();
		await expect(relays.getByText(`ws://localhost:${port}/wisp/`)).toBeVisible();
		await expect(relays.getByText(/Added by you\. \d+ ms median/)).toBeVisible({ timeout: 15_000 });
		await page.keyboard.press("Escape");

		cut = true;
		await Promise.all(live.map((ws) => ws.close({ code: 1011 }).catch(() => {})));
		await omnibox(page).fill("https://example.com/");
		await omnibox(page).press("Enter");
		// The tab takes its title from the proxied page, so this only passes if the page came through a relay.
		await expect(page.getByRole("tab", { name: /Example Domain/ })).toBeVisible({ timeout: 45_000 });

		await page.getByRole("button", { name: "Shirasaya menu" }).click();
		await page.getByText("Connection Center").click();
		await expect(relays.locator("li", { hasText: `ws://localhost:${port}/wisp/` }).getByText("In use")).toBeVisible();
		await expect(relays.getByText(/This server\. Not answering/)).toBeVisible();
	} finally {
		await backup.stop(100);
	}
});

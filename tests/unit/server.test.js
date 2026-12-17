// Security tests against a real server instance: headers, admin auth, WebSocket origin checks,
// connection limits and the relay's destination policy (SSRF / private network / ports).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import WS from "ws";
import { createShirasayaServer } from "../../server/index.js";
import { RateLimiter, originAllowed, tokenMatches } from "../../server/security.js";
import { parseOrigins, parseRelays } from "../../server/config.js";

const TOKEN = "test-admin-token-0123456789abcdef";
let app;
let base;
let port;

before(async () => {
	app = await createShirasayaServer({ host: "127.0.0.1", port: 0, adminToken: TOKEN, maxSocketsPerIp: 3, logLevel: "silent" });
	({ port } = await app.start());
	base = `http://127.0.0.1:${port}`;
});
after(() => app.stop(100));

// Minimal Wisp v1 client (CONNECT out, CLOSE reason back), so the test can send a browser-like Origin.
const HOST_BLOCKED = 0x48;
function wispConnect(origin = base) {
	return new Promise((resolve, reject) => {
		const ws = new WS(`ws://127.0.0.1:${port}/wisp/`, undefined, { origin });
		const waiting = new Map();
		let next = 1;
		ws.on("unexpected-response", () => reject(new Error("upgrade refused")));
		ws.on("error", reject);
		ws.once("message", () => resolve(conn)); // server greets with CONTINUE on stream 0
		ws.on("message", (buf) => {
			const type = buf[0];
			const id = buf.readUInt32LE(1);
			if (type === 0x04 && waiting.has(id)) waiting.get(id)(buf[5]);
		});
		const conn = {
			close: () => ws.close(),
			closeReason(host, p, ms = 8000) {
				const id = next++;
				const name = Buffer.from(host);
				const pkt = Buffer.alloc(8 + name.length);
				pkt[0] = 0x01; // CONNECT
				pkt.writeUInt32LE(id, 1);
				pkt[5] = 0x01; // TCP
				pkt.writeUInt16LE(p, 6);
				name.copy(pkt, 8);
				ws.send(pkt);
				return new Promise((r) => {
					waiting.set(id, r);
					setTimeout(() => r("timeout"), ms);
				});
			},
		};
	});
}
const streamCloseReason = (conn, host, p, ms) => conn.closeReason(host, p, ms);

test("security headers are set on app responses", async () => {
	const r = await fetch(`${base}/api/health`);
	assert.equal(r.status, 200);
	assert.equal(r.headers.get("x-content-type-options"), "nosniff");
	assert.equal(r.headers.get("referrer-policy"), "no-referrer");
	assert.match(r.headers.get("content-security-policy"), /frame-ancestors 'self'/);
	assert.match(r.headers.get("permissions-policy"), /camera=\(\)/);
});

test("admin API requires the bearer token", async () => {
	assert.equal((await fetch(`${base}/api/admin/stats`)).status, 401);
	assert.equal((await fetch(`${base}/api/admin/stats`, { headers: { Authorization: "Bearer wrong" } })).status, 401);
	const ok = await fetch(`${base}/api/admin/stats`, { headers: { Authorization: `Bearer ${TOKEN}` } });
	assert.equal(ok.status, 200);
	const body = await ok.json();
	assert.ok(body.memory.rss > 0);
	// Dashboard counters are plain numbers; no client addresses are ever exposed.
	assert.equal(typeof body.counters.requests, "number");
	assert.ok(Array.isArray(body.history));
	assert.doesNotMatch(JSON.stringify(body), /127\.0\.0\.1|::1/);
});

test("admin API is disabled without a configured token", async () => {
	const other = await createShirasayaServer({ host: "127.0.0.1", port: 0, adminToken: "", logLevel: "silent" });
	const { port: p } = await other.start();
	assert.equal((await fetch(`http://127.0.0.1:${p}/api/admin/stats`, { headers: { Authorization: "Bearer x" } })).status, 404);
	await other.stop(100);
});

test("runtime files are restricted to the Scramjet bundles", async () => {
	assert.equal((await fetch(`${base}/scram/scramjet.js`)).status, 200);
	assert.equal((await fetch(`${base}/scram/package.json`)).status, 404);
	assert.equal((await fetch(`${base}/controller/..%2Fpackage.json`)).status, 404);
	assert.equal((await fetch(`${base}/libcurl/index.mjs`)).status, 404);
});

test("WebSocket upgrades from another site's origin are refused", async () => {
	const status = await new Promise((resolve) => {
		const ws = new WS(`ws://127.0.0.1:${port}/wisp/`, { origin: "https://evil.example" });
		ws.on("unexpected-response", (_req, res) => resolve(res.statusCode));
		ws.on("open", () => resolve(101));
		ws.on("error", () => {});
	});
	assert.equal(status, 403);
});

test("WebSocket upgrades to other paths are refused", async () => {
	const status = await new Promise((resolve) => {
		const ws = new WS(`ws://127.0.0.1:${port}/other`, { origin: base });
		ws.on("unexpected-response", (_req, res) => resolve(res.statusCode));
		ws.on("open", () => resolve(101));
		ws.on("error", () => {});
	});
	assert.equal(status, 404);
});

test("relay blocks loopback, private, link-local and metadata addresses", async () => {
	const conn = await wispConnect();
	for (const host of ["127.0.0.1", "localhost", "10.0.0.1", "192.168.1.1", "169.254.169.254", "[::1]", "0.0.0.0"]) {
		const reason = await streamCloseReason(conn, host.replace(/[[\]]/g, ""), 80);
		assert.equal(reason, HOST_BLOCKED, `${host} should be blocked`);
	}
	conn.close();
});

test("relay only allows web ports", async () => {
	const conn = await wispConnect();
	assert.equal(await streamCloseReason(conn, "example.com", 25), 0x48);
	assert.equal(await streamCloseReason(conn, "example.com", 22), 0x48);
	// Positive control: a public host on 443 is allowed, so the stream stays open (no CLOSE).
	assert.equal(await streamCloseReason(conn, "example.com", 443, 3000), "timeout");
	conn.close();
});

test("per-IP socket limit is enforced", async () => {
	const open = [];
	for (let i = 0; i < 3; i++) open.push(await wispConnect());
	await assert.rejects(wispConnect());
	open.forEach((c) => c.close());
});

test("rate limiter refuses bursts over the limit and refills", () => {
	const rl = new RateLimiter(3);
	assert.ok(rl.take("a") && rl.take("a") && rl.take("a"));
	assert.equal(rl.take("a"), false);
	assert.ok(rl.take("b"));
	rl.stop();
});

test("origin check matches host or configured public URL only", () => {
	const req = (origin, host = "equinox.test") => ({ headers: { origin, host } });
	assert.ok(originAllowed(req("https://equinox.test"), ""));
	assert.ok(!originAllowed(req("https://equinox.test.evil.com"), ""));
	assert.ok(!originAllowed(req(undefined), ""));
	assert.ok(originAllowed(req("https://proxy.example.org", "internal:8080"), "https://proxy.example.org"));
	assert.ok(tokenMatches("abc", "abc") && !tokenMatches("abc", "abd") && !tokenMatches("", ""));
});

test("allowed origins are exact, and a wildcard never opens the relay to every site", () => {
	assert.deepEqual(parseOrigins("https://a.example, *, https://b.example:8443/path, ftp://x.example, http://evil.example, http://localhost:5173, nonsense"), ["https://a.example", "https://b.example:8443", "http://localhost:5173"]);
	const req = (origin) => ({ headers: { origin, host: "equinox.test" } });
	const allowed = parseOrigins("https://a.example");
	assert.ok(originAllowed(req("https://a.example"), "", allowed));
	assert.ok(!originAllowed(req("https://a.example.evil.com"), "", allowed));
	assert.ok(!originAllowed(req("http://a.example"), "", allowed));
	assert.ok(!originAllowed(req("https://evil.example"), "", parseOrigins("*")));
});

test("relay list keeps wss:// (and localhost ws://) URLs only, at most 8", () => {
	assert.deepEqual(parseRelays("wss://r1.example/wisp/, ws://r2.example/wisp/, ws://127.0.0.1:9000/wisp/, https://r3.example, junk"), ["wss://r1.example/wisp/", "ws://127.0.0.1:9000/wisp/"]);
	assert.equal(parseRelays(Array.from({ length: 12 }, (_, i) => `wss://r${i}.example/wisp/`).join(",")).length, 8);
});

test("a listed origin can open the relay; other sites still can't, and /api/status advertises backup relays", async () => {
	const other = await createShirasayaServer({ host: "127.0.0.1", port: 0, allowedOrigins: ["https://partner.example"], relays: ["wss://backup.example/wisp/"], logLevel: "silent" });
	const { port: p } = await other.start();
	const upgrade = (origin) =>
		new Promise((resolve) => {
			const ws = new WS(`ws://127.0.0.1:${p}/wisp/`, { origin });
			ws.on("open", () => (ws.close(), resolve("open")));
			ws.on("unexpected-response", (_q, res) => resolve(res.statusCode));
			ws.on("error", () => resolve("error"));
		});
	assert.equal(await upgrade("https://partner.example"), "open");
	assert.equal(await upgrade("https://evil.example"), 403);
	const st = await (await fetch(`http://127.0.0.1:${p}/api/status`)).json();
	assert.deepEqual(st.relays, ["wss://backup.example/wisp/"]);
	await other.stop(100);
});

test("behind a trusted proxy, spoofed X-Forwarded-For entries cannot dodge the rate limit", async () => {
	const proxied = await createShirasayaServer({ host: "127.0.0.1", port: 0, trustProxy: true, httpRatePerMin: 3, logLevel: "silent" });
	const { port: p } = await proxied.start();
	const codes = [];
	for (let i = 0; i < 6; i++) {
		// A client forges the first entry; the proxy appends the real address (203.0.113.7) last.
		const r = await fetch(`http://127.0.0.1:${p}/api/health`, { headers: { "X-Forwarded-For": `10.9.8.${i}, 203.0.113.7` } });
		codes.push(r.status);
	}
	await proxied.stop(100);
	assert.deepEqual(codes.slice(0, 3), [200, 200, 200]);
	assert.ok(codes.slice(3).every((c) => c === 429), `expected 429s, got ${codes}`);
});

test("relay prefers IPv4 so hosts with unroutable IPv6 still connect, and keeps private-IP blocking", async () => {
	const { server: wisp } = await import("@mercuryworkshop/wisp-js/server");
	assert.equal(wisp.options.dns_result_order, "ipv4first");
	assert.equal(wisp.options.allow_private_ips, false);
	assert.equal(wisp.options.allow_loopback_ips, false);
});

test("wallpapers: lists media in the folder, streams with range requests, and serves nothing else", async () => {
	const { mkdtempSync, writeFileSync } = await import("node:fs");
	const { tmpdir } = await import("node:os");
	const { join } = await import("node:path");
	const dir = mkdtempSync(join(tmpdir(), "eqx-wall-"));
	writeFileSync(join(dir, "gargantua.mp4"), Buffer.alloc(4096, 7));
	writeFileSync(join(dir, "my_night-sky.jpg"), Buffer.alloc(16, 1));
	writeFileSync(join(dir, "notes.txt"), "secret");
	// One wallpaper in three files: two encodings and its still.
	writeFileSync(join(dir, "shirasaya.mp4"), Buffer.alloc(64, 1));
	writeFileSync(join(dir, "shirasaya.webm"), Buffer.alloc(64, 2));
	writeFileSync(join(dir, "shirasaya.jpg"), Buffer.alloc(16, 3));
	const w = await createShirasayaServer({ host: "127.0.0.1", port: 0, wallpaperDir: dir, logLevel: "silent" });
	const { port: p } = await w.start();
	const at = `http://127.0.0.1:${p}`;
	assert.deepEqual(await (await fetch(`${at}/api/wallpapers`)).json(), [
		{ id: "gargantua", name: "Gargantua", url: "/wallpapers/gargantua.mp4", kind: "video", sources: [{ url: "/wallpapers/gargantua.mp4", type: "video/mp4" }] },
		{ id: "my_night-sky", name: "My Night Sky", url: "/wallpapers/my_night-sky.jpg", kind: "image" },
		{
			id: "shirasaya",
			name: "Shirasaya",
			url: "/wallpapers/shirasaya.mp4",
			kind: "video",
			sources: [
				{ url: "/wallpapers/shirasaya.webm", type: "video/webm" },
				{ url: "/wallpapers/shirasaya.mp4", type: "video/mp4" },
			],
			poster: "/wallpapers/shirasaya.jpg",
		},
	]);
	const part = await fetch(`${at}/wallpapers/gargantua.mp4`, { headers: { Range: "bytes=0-99" } });
	assert.equal(part.status, 206);
	assert.equal((await part.arrayBuffer()).byteLength, 100);
	assert.equal((await fetch(`${at}/wallpapers/notes.txt`)).status, 404);
	assert.equal((await fetch(`${at}/wallpapers/..%2Fpackage.json`)).status, 404);
	await w.stop(100);
});

test("remote access: tunnel requests need pairing; local requests don't; the key is checked and rate limited", async () => {
	const KEY = "k".repeat(16) + "0123456789abcdef0123";
	const srv = await createShirasayaServer({ host: "127.0.0.1", port: 0, remoteKey: KEY, logLevel: "silent" });
	const { port: p } = await srv.start();
	const url = `http://127.0.0.1:${p}`;
	const cf = { "CF-Connecting-IP": "198.51.100.4" };
	// Local use is unchanged.
	assert.equal((await fetch(`${url}/api/health`)).status, 200);
	// Through the tunnel without pairing: everything but the pairing page is locked.
	assert.equal((await fetch(`${url}/api/health`, { headers: cf })).status, 401);
	const locked = await fetch(`${url}/`, { headers: { ...cf, Accept: "text/html" } });
	assert.equal(locked.status, 401);
	assert.match(await locked.text(), /pairing link/);
	assert.equal((await fetch(`${url}/pair`, { headers: cf })).status, 200);
	assert.equal((await fetch(`${url}/pair.js`, { headers: cf })).status, 200);
	const pair = (key, ip = "198.51.100.4") => fetch(`${url}/api/pair`, { method: "POST", headers: { "CF-Connecting-IP": ip, "Content-Type": "application/json" }, body: JSON.stringify({ key }) });
	assert.equal((await pair("wrong-key")).status, 403);
	const ok = await pair(KEY);
	assert.equal(ok.status, 200);
	const cookie = ok.headers.get("set-cookie");
	assert.match(cookie, /^eqx_pair=[0-9a-f]{64}; Path=\/; Max-Age=\d+; HttpOnly; Secure; SameSite=Lax$/);
	assert.ok(!cookie.includes(KEY), "the cookie never contains the key itself");
	const jar = cookie.split(";")[0];
	assert.equal((await fetch(`${url}/api/health`, { headers: { ...cf, Cookie: jar } })).status, 200);
	assert.equal((await fetch(`${url}/api/health`, { headers: { ...cf, Cookie: "eqx_pair=" + "0".repeat(64) } })).status, 401);
	// The relay needs pairing too.
	const upgrade = (headers) =>
		new Promise((resolve) => {
			const ws = new WS(`ws://127.0.0.1:${p}/wisp/`, { origin: url, headers });
			ws.on("open", () => (ws.close(), resolve("open")));
			ws.on("unexpected-response", (_q, res) => resolve(res.statusCode));
			ws.on("error", () => resolve("error"));
		});
	assert.equal(await upgrade(cf), 401);
	assert.equal(await upgrade({ ...cf, Cookie: jar }), "open");
	assert.equal(await upgrade({}), "open");
	// Guessing is rate limited per remote device (10 a minute).
	const codes = [];
	for (let i = 0; i < 12; i++) codes.push((await pair("guess" + i, "203.0.113.9")).status);
	assert.ok(codes.slice(0, 10).every((c) => c === 403) && codes.slice(10).every((c) => c === 429), `got ${codes}`);
	await srv.stop(100);
});

test("remote access stays off without a long enough key", async () => {
	const { loadConfig } = await import("../../server/config.js");
	assert.equal(loadConfig({ SHIRASAYA_REMOTE_KEY: "short" }).remoteKey, "");
	const srv = await createShirasayaServer({ host: "127.0.0.1", port: 0, logLevel: "silent" });
	const { port: p } = await srv.start();
	assert.equal((await fetch(`http://127.0.0.1:${p}/api/health`, { headers: { "CF-Connecting-IP": "198.51.100.4" } })).status, 200);
	assert.equal((await fetch(`http://127.0.0.1:${p}/pair`)).status === 401, false);
	await srv.stop(100);
});

test("public remote access: no pairing, but each remote visitor still gets their own rate limit", async () => {
	const srv = await createShirasayaServer({ host: "127.0.0.1", port: 0, remoteOpen: true, remoteKey: "x".repeat(40), httpRatePerMin: 2, logLevel: "silent" });
	const { port: p } = await srv.start();
	const get = (ip) => fetch(`http://127.0.0.1:${p}/api/health`, { headers: { "CF-Connecting-IP": ip } }).then((r) => r.status);
	assert.deepEqual([await get("198.51.100.1"), await get("198.51.100.1"), await get("198.51.100.1")], [200, 200, 429]);
	assert.equal(await get("198.51.100.2"), 200, "another visitor has their own budget");
	await srv.stop(100);
});

test("settings from before the rename (EQUINOX_*) still apply, and SHIRASAYA_* wins when both are set", async () => {
	const { loadConfig } = await import("../../server/config.js");
	const c = loadConfig({ EQUINOX_ALLOWED_PORTS: "443", EQUINOX_ADMIN_TOKEN: "t".repeat(30), EQUINOX_LOG_LEVEL: "info", SHIRASAYA_LOG_LEVEL: "error" });
	assert.deepEqual(c.allowedPorts, [443]);
	assert.equal(c.adminToken, "t".repeat(30));
	assert.equal(c.logLevel, "error");
});

test("weather only accepts a place name, never a URL or address", async () => {
	for (const place of ["", "http://127.0.0.1/", "a<b>", "x".repeat(0)]) {
		const r = await fetch(`${base}/api/weather?place=${encodeURIComponent(place)}`);
		assert.equal(r.status, 400, place);
		assert.match((await r.json()).error, /town or city/);
	}
});

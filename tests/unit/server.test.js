// Security tests against a real server instance: headers, admin auth, WebSocket origin checks,
// connection limits and the relay's destination policy (SSRF / private network / ports).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import WS from "ws";
import { createEquinoxServer } from "../../server/index.js";
import { RateLimiter, originAllowed, tokenMatches } from "../../server/security.js";
import { parseOrigins, parseRelays } from "../../server/config.js";

const TOKEN = "test-admin-token-0123456789abcdef";
let app;
let base;
let port;

before(async () => {
	app = await createEquinoxServer({ host: "127.0.0.1", port: 0, adminToken: TOKEN, maxSocketsPerIp: 3, logLevel: "silent" });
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
	const other = await createEquinoxServer({ host: "127.0.0.1", port: 0, adminToken: "", logLevel: "silent" });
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
	const other = await createEquinoxServer({ host: "127.0.0.1", port: 0, allowedOrigins: ["https://partner.example"], relays: ["wss://backup.example/wisp/"], logLevel: "silent" });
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
	const proxied = await createEquinoxServer({ host: "127.0.0.1", port: 0, trustProxy: true, httpRatePerMin: 3, logLevel: "silent" });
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

test("with an access code, pages, APIs and the relay stay locked until the code is entered", async () => {
	const locked = await createEquinoxServer({ host: "127.0.0.1", port: 0, accessCode: "7KQMRX4DPZ9T", logLevel: "silent" });
	const { port: p } = await locked.start();
	const at = `http://127.0.0.1:${p}`;
	const upgrade = (cookie) =>
		new Promise((resolve) => {
			const ws = new WS(`ws://127.0.0.1:${p}/wisp/`, { origin: at, headers: cookie ? { Cookie: cookie } : {} });
			ws.on("open", () => (ws.close(), resolve("open")));
			ws.on("unexpected-response", (_q, res) => resolve(res.statusCode));
			ws.on("error", () => resolve("error"));
		});
	const unlock = (code) => fetch(`${at}/unlock`, { method: "POST", redirect: "manual", headers: { "Content-Type": "application/x-www-form-urlencoded", Origin: at }, body: new URLSearchParams({ code }) });

	assert.equal((await fetch(`${at}/api/status`)).status, 401);
	const nav = await fetch(`${at}/`, { redirect: "manual", headers: { Accept: "text/html" } });
	assert.equal(nav.status, 303);
	assert.equal(nav.headers.get("location"), "/unlock");
	assert.match(await (await fetch(`${at}/unlock`)).text(), /Equinox is locked/);
	assert.equal((await fetch(`${at}/api/health`)).status, 200);
	assert.equal(await upgrade(), 401);
	assert.equal(await upgrade("eqx_access=forged"), 401);

	assert.equal((await unlock("WRONGCODE1")).status, 401);
	const ok = await unlock("7kqm-rx4d-pz9t"); // case, spaces and dashes don't matter
	assert.equal(ok.status, 303);
	const cookie = ok.headers.get("set-cookie");
	assert.match(cookie, /HttpOnly/);
	assert.match(cookie, /SameSite=Lax/);
	assert.doesNotMatch(cookie, /7KQM/);
	const jar = cookie.split(";")[0];
	assert.equal((await fetch(`${at}/api/status`, { headers: { Cookie: jar } })).status, 200);
	assert.equal(await upgrade(jar), "open");

	const codes = [];
	for (let i = 0; i < 12; i++) codes.push((await unlock(`GUESS${i}XYZ`)).status);
	assert.ok(codes.includes(429), `guessing should be rate limited, got ${codes}`);
	await locked.stop(100);
});

test("an access code too short to be safe refuses to start rather than leaving the server open", async () => {
	await assert.rejects(createEquinoxServer({ host: "127.0.0.1", port: 0, accessCode: "", accessCodeTooShort: true, logLevel: "silent" }), /at least 8/);
});

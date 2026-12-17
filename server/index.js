// Shirasaya server: serves the web app, the Scramjet runtime files and the Wisp relay.
import { createServer as createHttpServer } from "node:http";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { existsSync, readdirSync } from "node:fs";
import os from "node:os";
import Fastify from "fastify";
import fastifyStatic from "@fastify/static";
import { server as wisp, logging } from "@mercuryworkshop/wisp-js/server";
import { loadConfig } from "./config.js";
import { loadAiConfig, registerAi } from "./ai.js";
import { RateLimiter, SocketTracker, tokenMatches, originAllowed, SECURITY_HEADERS } from "./security.js";
import { createRemoteGate } from "./remote.js";

const here = dirname(fileURLToPath(import.meta.url));
// Each Scramjet package's main entry sits in its dist/ folder, which holds the browser bundles.
const distOf = (name) => dirname(fileURLToPath(import.meta.resolve(name)));
const distDir = process.env.SHIRASAYA_DIST_DIR || join(here, "..", "dist");

export async function createShirasayaServer(overrides = {}) {
	const cfg = { ...loadConfig(), ...overrides };
	const startedAt = Date.now();

	logging.set_level(cfg.production ? logging.NONE : logging.ERROR);
	Object.assign(wisp.options, {
		allow_udp_streams: false,
		allow_private_ips: false,
		allow_loopback_ips: false,
		allow_direct_ip: true,
		port_whitelist: cfg.allowedPorts,
		hostname_blacklist: cfg.blockedHosts.length ? cfg.blockedHosts.map((h) => new RegExp(`(^|\\.)${h.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i")) : null,
		stream_limit_per_host: 64,
		stream_limit_total: cfg.maxStreamsPerSocket,
		parse_real_ip: cfg.trustProxy,
		...(cfg.dnsServers.length ? { dns_method: "resolve", dns_servers: cfg.dnsServers } : {}),
		wisp_motd: null,
		// One address is chosen per hostname. "verbatim" can pick an IPv6 address on networks that
		// advertise IPv6 but can't route it, and the connection then fails ("could not connect").
		// Browsers fall back to IPv4 there; this does the same. The private-IP filter still applies.
		dns_result_order: "ipv4first",
	});

	const limiter = new RateLimiter(cfg.httpRatePerMin);
	const sockets = new SocketTracker({ perIp: cfg.maxSocketsPerIp, total: cfg.maxSocketsTotal });
	let draining = false;
	const counters = { requests: 0, rateLimited: 0, rejected: {} };

	const remote = cfg.remoteOpen ? null : createRemoteGate(cfg.remoteKey);
	const behindTunnel = !!remote || cfg.remoteOpen;
	const loopback = (a) => a === "127.0.0.1" || a === "::1" || a === "::ffff:127.0.0.1";
	const clientIp = (req) => {
		// Through the launcher's tunnel every visitor arrives from cloudflared on this computer, so the
		// visitor's own address (set by Cloudflare) keeps per-device limits per device.
		const cf = req.headers["cf-connecting-ip"];
		if (behindTunnel && typeof cf === "string" && cf && loopback(req.socket.remoteAddress)) return `cf:${cf.slice(0, 64)}`;
		if (cfg.trustProxy) {
			const xf = req.headers["x-forwarded-for"];
			// The trusted proxy appends the address it saw; earlier entries are client-supplied and spoofable.
			if (typeof xf === "string" && xf) return xf.split(",").at(-1).trim();
		}
		return req.socket.remoteAddress || "unknown";
	};
	const isHttps = (req) => req.socket.encrypted || (cfg.trustProxy && req.headers["x-forwarded-proto"] === "https");

	const fastify = Fastify({
		logger: { level: cfg.logLevel === "silent" ? "silent" : cfg.logLevel, redact: ["req.headers.authorization", "req.headers.cookie"] },
		trustProxy: cfg.trustProxy,
		connectionTimeout: 30_000,
		requestTimeout: 30_000,
		bodyLimit: 64 * 1024,
		serverFactory: (handler) => {
			const server = createHttpServer({ headersTimeout: 20_000, requestTimeout: 30_000 }, (req, res) => {
				if (draining) {
					res.writeHead(503, { Connection: "close", "Retry-After": "5" }).end();
					return;
				}
				if (cfg.forceHttps && cfg.trustProxy && !isHttps(req) && req.headers.host) {
					res.writeHead(301, { Location: `https://${req.headers.host}${req.url}` }).end();
					return;
				}
				counters.requests++;
				if (!limiter.take(clientIp(req))) {
					counters.rateLimited++;
					res.writeHead(429, { "Retry-After": "10", "Content-Type": "text/plain" }).end("Too many requests");
					return;
				}
				for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v);
				if (remote?.guard(req, res, (req.url || "").split("?")[0])) return;
				if (isHttps(req)) res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
				handler(req, res);
			});
			server.on("upgrade", (req, socket, head) => {
				const ip = clientIp(req);
				const path = (req.url || "").split("?")[0];
				const reject = (code, msg) => {
					counters.rejected[code] = (counters.rejected[code] || 0) + 1;
					socket.end(`HTTP/1.1 ${code} ${msg}\r\nConnection: close\r\n\r\n`);
				};
				if (draining) return reject(503, "Service Unavailable");
				if (path !== "/wisp/") return reject(404, "Not Found");
				if (!originAllowed(req, cfg.publicUrl, cfg.allowedOrigins)) return reject(403, "Forbidden");
				if (remote && remote.viaTunnel(req) && !remote.paired(req)) return reject(401, "Unauthorized");
				if (!sockets.canOpen(ip)) return reject(429, "Too Many Requests");
				sockets.add(ip, socket);
				socket.setTimeout(cfg.idleSocketTimeoutMs, () => socket.destroy());
				wisp.routeRequest(req, socket, head);
			});
			return server;
		},
	});

	const serve = (root, prefix, extra = {}) =>
		fastify.register(fastifyStatic, { root, prefix, decorateReply: false, wildcard: true, ...extra });

	// Scramjet runtime (versions pinned in package-lock; served locally, never fetched at runtime).
	// A production build copies these into dist/runtime with .br/.gz copies (scripts/postbuild.js);
	// without one (dev), they come straight from node_modules.
	const built = existsSync(join(distDir, "runtime", "libcurl", "index.js"));
	const runtime = (dir, pkg) => (built ? { root: join(distDir, "runtime", dir), preCompressed: true } : { root: distOf(pkg) });
	const rt = (dir, pkg, allowedPath) => {
		const { root, ...extra } = runtime(dir, pkg);
		serve(root, `/${dir}/`, { allowedPath, ...extra });
	};
	rt("scram", "@mercuryworkshop/scramjet", (p) => /^\/scramjet\.(js|wasm)$/.test(p));
	rt("controller", "@mercuryworkshop/scramjet-controller", (p) => /^\/controller\.(api|inject|sw)\.js$/.test(p));
	rt("scramutils", "@mercuryworkshop/scramjet-utils", (p) => p === "/scramjet-utils.js");
	rt("libcurl", "@mercuryworkshop/libcurl-transport", (p) => p === "/index.js");

	// Wallpapers: whatever videos and images the operator puts in the folder. Range requests work, so
	// browsers can stream and loop large videos.
	const wallDir = cfg.wallpaperDir || join(here, "..", "wallpapers");
	const WALL = /\.(mp4|webm|m4v|mov|jpe?g|png|webp|gif|avif)$/i;
	const WALL_NAMES = { gargantua: "Gargantua", "blue-singularity": "Blue Singularity", shirasaya: "Shirasaya" };
	const VIDEO = /\.(mp4|webm|m4v|mov)$/i;
	// Files that share a name are one wallpaper: its video encodings (WebM first, the smaller one, then
	// MP4, which plays everywhere) and a still image, used as the poster and the fallback.
	const VIDEO_ORDER = { webm: 0, mp4: 1, m4v: 2, mov: 3 };
	fastify.get("/api/wallpapers", async () => {
		let files = [];
		try {
			files = readdirSync(wallDir).filter((f) => WALL.test(f)).sort().slice(0, 120);
		} catch {}
		const byId = new Map();
		for (const f of files) {
			const id = f.replace(/\.[^.]+$/, "");
			const ext = f.slice(id.length + 1).toLowerCase();
			const url = `/wallpapers/${encodeURIComponent(f)}`;
			const w = byId.get(id) || { videos: [], image: "" };
			if (VIDEO.test(f)) w.videos.push({ url, type: ext === "webm" ? "video/webm" : ext === "mov" ? "video/quicktime" : "video/mp4", ext });
			else if (!w.image) w.image = url;
			byId.set(id, w);
		}
		return [...byId].slice(0, 60).map(([id, w]) => {
			const name = WALL_NAMES[id] || id.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
			if (!w.videos.length) return { id, name, url: w.image, kind: "image" };
			const sources = w.videos.sort((a, b) => VIDEO_ORDER[a.ext] - VIDEO_ORDER[b.ext]).map(({ url, type }) => ({ url, type }));
			return { id, name, url: sources[sources.length - 1].url, kind: "video", sources, ...(w.image ? { poster: w.image } : {}) };
		});
	});
	if (existsSync(wallDir)) serve(wallDir, "/wallpapers/", { allowedPath: (p) => WALL.test(p), cacheControl: false });

	const hasDist = existsSync(join(distDir, "index.html"));
	if (hasDist) {
		fastify.register(fastifyStatic, {
			root: distDir,
			prefix: "/",
			wildcard: true,
			cacheControl: false,
			preCompressed: true,
		});
	}
	fastify.addHook("onSend", async (req, reply) => {
		const path = req.url.split("?")[0];
		if (path.startsWith("/assets/")) reply.header("Cache-Control", "public, max-age=31536000, immutable");
		else if (/^\/(scram|controller|scramutils|libcurl|wallpapers)\//.test(path)) reply.header("Cache-Control", "public, max-age=86400");
		else if (!reply.getHeader("Cache-Control")) reply.header("Cache-Control", "no-cache");
	});

	fastify.get("/api/health", async () => ({ ok: true, version: cfg.version, uptime: Math.round((Date.now() - startedAt) / 1000), bootId: cfg.bootId }));

	fastify.get("/api/status", async () => ({
		ok: true,
		version: cfg.version,
		bootId: cfg.bootId,
		transport: "libcurl",
		wisp: "/wisp/",
		allowedPorts: cfg.allowedPorts,
		relays: cfg.relays,
		load: sockets.count < cfg.maxSocketsTotal * 0.8 ? "normal" : "high",
	}));

	registerAi(fastify, { cfg, ai: overrides.ai || loadAiConfig(), clientIp });
	remote?.register(fastify, clientIp);

	// Search suggestions from a fixed upstream (no user-controlled destination, so no SSRF surface).
	const suggestCache = new Map();
	fastify.get("/api/suggest", async (req, reply) => {
		const q = String(req.query.q || "").slice(0, 120).trim();
		if (!q) return [];
		if (suggestCache.has(q)) return suggestCache.get(q);
		try {
			const r = await fetch(`https://duckduckgo.com/ac/?type=list&q=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(2500), headers: { "User-Agent": "Mozilla/5.0 Shirasaya" } });
			const d = await r.json();
			const list = Array.isArray(d?.[1]) ? d[1].filter((s) => typeof s === "string").slice(0, 8) : [];
			suggestCache.set(q, list);
			if (suggestCache.size > 2000) suggestCache.delete(suggestCache.keys().next().value);
			return list;
		} catch {
			return reply.code(200).send([]);
		}
	});

	// Weather for the home widget, from Open-Meteo (free, no key). Fixed upstream hosts and the user
	// only supplies a place name, so there's no SSRF surface. Open-Meteo sees this server, not the
	// visitor. Answers are cached for 10 minutes per place.
	const weatherCache = new Map();
	const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
	fastify.get("/api/weather", async (req, reply) => {
		const place = String(req.query.place || "").trim().slice(0, 80);
		if (!place || !/^[\p{L}\p{M}\p{N} .,'()-]+$/u.test(place)) return reply.code(400).send({ error: "Type a town or city name, like Lisbon or New York." });
		const key = place.toLowerCase();
		const hit = weatherCache.get(key);
		if (hit && Date.now() - hit.at < 600_000) return hit.value;
		try {
			const opts = { signal: AbortSignal.timeout(5000), headers: { "User-Agent": "Shirasaya" } };
			const g = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&format=json&name=${encodeURIComponent(place)}`, opts)).json();
			const loc = g?.results?.[0];
			if (!loc || num(loc.latitude) === null || num(loc.longitude) === null) return reply.code(404).send({ error: `Couldn't find a place called ${place}. Check the spelling, or add the country.` });
			const f = await (
				await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&current=temperature_2m,weather_code,wind_speed_10m,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=4`, opts)
			).json();
			const d = f?.daily;
			if (!f?.current || !Array.isArray(d?.time)) throw new Error("unexpected answer");
			const value = {
				place: [loc.name, loc.admin1, loc.country].filter((x) => typeof x === "string").join(", ").slice(0, 120),
				current: { temp: num(f.current.temperature_2m), code: num(f.current.weather_code), wind: num(f.current.wind_speed_10m), day: f.current.is_day === 1 },
				daily: d.time.slice(0, 4).map((date, i) => ({ date: String(date).slice(0, 10), code: num(d.weather_code?.[i]), max: num(d.temperature_2m_max?.[i]), min: num(d.temperature_2m_min?.[i]) })),
				source: "Open-Meteo",
			};
			weatherCache.set(key, { at: Date.now(), value });
			if (weatherCache.size > 500) weatherCache.delete(weatherCache.keys().next().value);
			return value;
		} catch {
			return reply.code(502).send({ error: "The weather service didn't answer. Try again in a minute." });
		}
	});

	// Samples for the dashboard graphs: every 5 s, the last 10 minutes. Counts only, never addresses.
	const history = [];
	let lastReq = 0;
	let lastCpu = process.cpuUsage();
	let lastAt = Date.now();
	const sampler = setInterval(() => {
		const now = Date.now();
		const cpu = process.cpuUsage(lastCpu);
		history.push({
			t: now,
			sockets: sockets.count,
			rss: process.memoryUsage().rss,
			rps: Math.round(((counters.requests - lastReq) / ((now - lastAt) / 1000)) * 10) / 10,
			cpu: Math.round(((cpu.user + cpu.system) / 1000 / (now - lastAt)) * 1000) / 10,
		});
		if (history.length > 120) history.shift();
		lastReq = counters.requests;
		lastCpu = process.cpuUsage();
		lastAt = now;
	}, 5000);
	sampler.unref();

	const stats = () => {
		const mem = process.memoryUsage();
		return {
			version: cfg.version,
			uptime: Math.round((Date.now() - startedAt) / 1000),
			pid: process.pid,
			node: process.version,
			platform: `${os.platform()} ${os.arch()}`,
			cpu: process.cpuUsage(),
			memory: { rss: mem.rss, heapUsed: mem.heapUsed },
			connections: { active: sockets.count, totalOpened: sockets.opened, uniqueClients: sockets.byIp.size },
			limits: { perIp: cfg.maxSocketsPerIp, total: cfg.maxSocketsTotal, httpRatePerMin: cfg.httpRatePerMin },
			counters: { requests: counters.requests, rateLimited: counters.rateLimited, rejectedUpgrades: { ...counters.rejected } },
			history,
		};
	};

	// Admin API: disabled unless SHIRASAYA_ADMIN_TOKEN is set. Bearer token only (no cookies), so a
	// proxied page can never ride on ambient credentials.
	fastify.get("/api/admin/stats", async (req, reply) => {
		if (!cfg.adminToken) return reply.code(404).send({ error: "Not found" });
		const auth = req.headers.authorization || "";
		if (!tokenMatches(cfg.adminToken, auth.replace(/^Bearer\s+/i, ""))) return reply.code(401).send({ error: "Unauthorized" });
		return stats();
	});

	fastify.setNotFoundHandler((req, reply) => {
		const accept = req.headers.accept || "";
		if (hasDist && req.method === "GET" && accept.includes("text/html") && !req.url.startsWith("/api/")) {
			return reply.header("Cache-Control", "no-cache").sendFile("index.html", distDir);
		}
		return reply.code(404).type("application/json").send({ error: "Not found" });
	});

	async function start() {
		await fastify.listen({ port: cfg.port, host: cfg.host });
		const addr = fastify.server.address();
		return { port: addr.port, host: cfg.host };
	}

	async function stop(graceMs = 5000) {
		draining = true;
		clearInterval(sampler);
		const closing = fastify.close();
		const timer = setTimeout(() => sockets.destroyAll(), graceMs);
		// Wisp sockets are long-lived; give them the grace period, then force them closed.
		await Promise.race([closing, new Promise((r) => setTimeout(r, graceMs + 500))]);
		clearTimeout(timer);
		sockets.destroyAll();
		limiter.stop();
	}

	return { fastify, cfg, start, stop, stats, hasDist };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
	const app = await createShirasayaServer();
	if (app.cfg.adminTokenTooShort) console.warn("SHIRASAYA_ADMIN_TOKEN is shorter than 24 characters; admin API disabled.");
	if (!app.hasDist) console.warn(`No built web app at ${distDir}. Run "npm run build" first.`);
	const { port } = await app.start();
	const nets = Object.values(os.networkInterfaces()).flat().filter((n) => n && n.family === "IPv4" && !n.internal);
	console.log(`Shirasaya ${app.cfg.version} listening`);
	console.log(`  Local:   http://localhost:${port}`);
	if (["0.0.0.0", "::"].includes(app.cfg.host)) for (const n of nets) console.log(`  Network: http://${n.address}:${port}`);
	if (process.send) process.send({ type: "ready", port });

	let stopping = false;
	const shutdown = async (sig) => {
		if (stopping) return;
		stopping = true;
		console.log(`${sig} received, shutting down`);
		await app.stop();
		process.exit(0);
	};
	process.on("SIGINT", () => shutdown("SIGINT"));
	process.on("SIGTERM", () => shutdown("SIGTERM"));
	process.on("message", (m) => m && m.type === "shutdown" && shutdown("launcher"));
	process.on("uncaughtException", (err) => {
		console.error("Uncaught exception:", err);
		shutdown("uncaughtException").finally(() => process.exit(1));
	});
	process.on("unhandledRejection", (err) => console.error("Unhandled rejection:", err));
}

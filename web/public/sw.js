// Shirasaya service worker. One worker does both jobs so they never compete for scope:
//  1. Scramjet: proxied requests (under the controller's prefix) are routed through the proxy.
//  2. PWA: the Shirasaya shell is cached so the app opens instantly and offline.
importScripts("/controller/controller.sw.js");

const SHELL_CACHE = "equinox-shell-v3";
const SHELL = ["/", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png", "/favicon.svg"];

self.addEventListener("install", (event) => {
	event.waitUntil(
		caches
			.open(SHELL_CACHE)
			.then((c) => c.addAll(SHELL))
			.catch(() => {})
			.then(() => self.skipWaiting()),
	);
});

self.addEventListener("activate", (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) => Promise.all(keys.filter((k) => k.startsWith("equinox-shell-") && k !== SHELL_CACHE).map((k) => caches.delete(k))))
			.then(() => self.clients.claim()),
	);
});

const NEVER_CACHE = /^\/(api|wisp)\//;

async function shell(event) {
	const req = event.request;
	const url = new URL(req.url);
	// Hashed build assets: cache-first (they are immutable).
	if (url.pathname.startsWith("/assets/")) {
		const hit = await caches.match(req);
		if (hit) return hit;
		const res = await fetch(req);
		if (res.ok) caches.open(SHELL_CACHE).then((c) => c.put(req, res.clone()));
		return res;
	}
	// App navigations: network-first, fall back to the cached shell when offline.
	if (req.mode === "navigate") {
		try {
			const res = await fetch(req);
			if (res.ok) caches.open(SHELL_CACHE).then((c) => c.put("/", res.clone()));
			return res;
		} catch {
			return (await caches.match("/")) || Response.error();
		}
	}
	return fetch(req);
}

// Download manager. A page navigation that answers with a file (Content-Disposition: attachment, or
// a type the browser can't display) is handed to the browser's own downloader with a clean file
// name, while the bytes are counted on the way through so Shirasaya can show progress and cancel.
const downloads = new BroadcastChannel("equinox:downloads");
const active = new Map();
const VIEWABLE = /^(text\/|image\/|video\/|audio\/|font\/)|^application\/(ogg|xhtml\+xml|xml|json|javascript|ecmascript|pdf|manifest\+json|ld\+json|rss\+xml|atom\+xml|wasm)$/;

function realUrl(path) {
	const i = path.search(/https?%3A/i);
	try {
		return i === -1 ? "" : decodeURIComponent(path.slice(i));
	} catch {
		return "";
	}
}

function fileName(disposition, url, type) {
	let name = "";
	const star = /filename\*\s*=\s*(?:UTF-8|utf-8)?''([^;]+)/.exec(disposition);
	const plain = /filename\s*=\s*"?([^";]+)"?/.exec(disposition);
	try {
		name = star ? decodeURIComponent(star[1].trim()) : plain ? plain[1].trim() : "";
	} catch {}
	if (!name && url) {
		try {
			name = decodeURIComponent(new URL(url).pathname.split("/").filter(Boolean).pop() || "");
		} catch {}
	}
	name = name.replace(/[/\x5c:*?"<>|\u0000-\u001f]/g, "_").replace(/^\.+/, "").slice(0, 180);
	if (!name) name = `download${type === "application/zip" ? ".zip" : ""}`;
	return name;
}

function isDownload(req, res) {
	if (req.destination !== "iframe" && req.destination !== "document") return false;
	if (!res.body || res.status < 200 || res.status >= 300) return false;
	const disp = res.headers.get("content-disposition") || "";
	if (/^\s*attachment/i.test(disp)) return true;
	const type = (res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
	return type !== "" && !VIEWABLE.test(type);
}

function track(req, res) {
	const url = realUrl(new URL(req.url).pathname);
	const type = (res.headers.get("content-type") || "application/octet-stream").split(";")[0].trim();
	const name = fileName(res.headers.get("content-disposition") || "", url, type);
	const size = Number(res.headers.get("content-length")) || 0;
	const id = crypto.randomUUID();
	const reader = res.body.getReader();
	let received = 0;
	let last = 0;
	const post = (m) => downloads.postMessage({ id, ...m });
	post({ type: "start", name, url, size, mime: type, at: Date.now() });
	const body = new ReadableStream({
		start(c) {
			active.set(id, { c, reader });
		},
		async pull(c) {
			try {
				const { done, value } = await reader.read();
				if (done) {
					active.delete(id);
					post({ type: "done", received });
					return c.close();
				}
				received += value.byteLength;
				const now = Date.now();
				if (now - last > 200) (last = now), post({ type: "progress", received });
				c.enqueue(value);
			} catch (e) {
				active.delete(id);
				post({ type: "failed", received, error: String(e && e.message || e) });
				c.error(e);
			}
		},
		cancel() {
			active.delete(id);
			reader.cancel().catch(() => {});
			post({ type: "cancelled", received });
		},
	});
	const headers = new Headers(res.headers);
	const ascii = name.replace(/[^ -~]/g, "_").replace(/"/g, "");
	headers.set("content-disposition", `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`);
	return new Response(body, { status: res.status, statusText: res.statusText, headers });
}

downloads.onmessage = (e) => {
	const d = e.data;
	if (d && d.type === "cancel" && active.has(d.id)) {
		const { c, reader } = active.get(d.id);
		active.delete(d.id);
		reader.cancel().catch(() => {});
		try {
			c.error(new Error("Cancelled"));
		} catch {}
		downloads.postMessage({ id: d.id, type: "cancelled" });
	}
};

self.addEventListener("fetch", (event) => {
	if ($scramjetController.shouldRoute(event)) {
		const req = event.request;
		event.respondWith($scramjetController.route(event).then((res) => (isDownload(req, res) ? track(req, res) : res)));
		return;
	}
	const url = new URL(event.request.url);
	if (event.request.method !== "GET" || url.origin !== self.location.origin || NEVER_CACHE.test(url.pathname)) return;
	event.respondWith(shell(event));
});

self.addEventListener("message", (event) => {
	if (event.data && event.data.type === "equinox:skip-waiting") self.skipWaiting();
});

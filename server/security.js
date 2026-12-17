// Small, dependency-free abuse controls: per-IP HTTP rate limiting and socket accounting.
import { timingSafeEqual, createHash } from "node:crypto";

export class RateLimiter {
	constructor(perMinute) {
		this.capacity = Math.max(1, perMinute);
		this.refillPerMs = this.capacity / 60_000;
		this.buckets = new Map();
		this.sweep = setInterval(() => this.gc(), 60_000).unref();
	}
	take(key) {
		const now = Date.now();
		let b = this.buckets.get(key);
		if (!b) {
			b = { tokens: this.capacity, at: now };
			this.buckets.set(key, b);
		}
		b.tokens = Math.min(this.capacity, b.tokens + (now - b.at) * this.refillPerMs);
		b.at = now;
		if (b.tokens < 1) return false;
		b.tokens -= 1;
		return true;
	}
	gc() {
		const cutoff = Date.now() - 120_000;
		for (const [k, b] of this.buckets) if (b.at < cutoff) this.buckets.delete(k);
	}
	stop() {
		clearInterval(this.sweep);
	}
}

export class SocketTracker {
	constructor({ perIp, total }) {
		this.perIp = perIp;
		this.total = total;
		this.byIp = new Map();
		this.count = 0;
		this.sockets = new Set();
		this.opened = 0;
	}
	canOpen(ip) {
		return this.count < this.total && (this.byIp.get(ip) || 0) < this.perIp;
	}
	add(ip, socket) {
		this.count++;
		this.opened++;
		this.byIp.set(ip, (this.byIp.get(ip) || 0) + 1);
		this.sockets.add(socket);
		let done = false;
		const release = () => {
			if (done) return;
			done = true;
			this.count--;
			this.sockets.delete(socket);
			const n = (this.byIp.get(ip) || 1) - 1;
			if (n <= 0) this.byIp.delete(ip);
			else this.byIp.set(ip, n);
		};
		socket.once("close", release);
		socket.once("error", release);
	}
	destroyAll() {
		for (const s of this.sockets) s.destroy();
	}
}

const digest = (s) => createHash("sha256").update(String(s)).digest();
export function tokenMatches(expected, provided) {
	if (!expected || !provided) return false;
	return timingSafeEqual(digest(expected), digest(provided));
}

// Origin check for WebSocket upgrades: a browser page on another site must not be able to
// use this server as its relay (cross-site WebSocket hijacking / bandwidth theft).
export function originAllowed(req, publicUrl, allowedOrigins = []) {
	const origin = req.headers.origin;
	if (!origin) return false;
	let o;
	try {
		o = new URL(origin);
	} catch {
		return false;
	}
	if (publicUrl) {
		try {
			if (new URL(publicUrl).host === o.host) return true;
		} catch {}
	}
	if (allowedOrigins.includes(o.origin)) return true;
	return o.host === req.headers.host;
}

export const SECURITY_HEADERS = {
	"X-Content-Type-Options": "nosniff",
	"Referrer-Policy": "no-referrer",
	"Cross-Origin-Opener-Policy": "same-origin",
	"Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), hid=(), bluetooth=()",
	// The shell may only be framed by itself (proxied tabs are same-origin iframes).
	"Content-Security-Policy": [
		"default-src 'self'",
		"script-src 'self' 'wasm-unsafe-eval' blob:",
		"style-src 'self' 'unsafe-inline'",
		"img-src 'self' data: blob:",
		"media-src 'self' blob:",
		"font-src 'self' data:",
		"connect-src 'self' ws: wss: blob: data:",
		"worker-src 'self' blob:",
		"frame-src 'self' blob: data:",
		"frame-ancestors 'self'",
		"base-uri 'self'",
		"form-action 'self'",
		"object-src 'none'",
	].join("; "),
};

// Runtime configuration, read once from environment variables. No machine-specific defaults.
import { randomBytes } from "node:crypto";

const int = (v, d) => {
	const n = Number.parseInt(v ?? "", 10);
	return Number.isFinite(n) ? n : d;
};
const bool = (v, d) => (v == null || v === "" ? d : /^(1|true|yes|on)$/i.test(v));
const list = (v) => (v ? v.split(",").map((s) => s.trim()).filter(Boolean) : []);
const isLocal = (h) => h === "localhost" || h === "127.0.0.1" || h === "[::1]";
/** Exact origins (scheme://host[:port]) only; "*" and anything unparsable are dropped, so this can never open the relay to every site. */
export function parseOrigins(v) {
	return list(v).flatMap((s) => {
		try {
			const u = new URL(s);
			return (u.protocol === "https:" || (u.protocol === "http:" && isLocal(u.hostname))) && u.origin !== "null" ? [u.origin] : [];
		} catch {
			return [];
		}
	});
}
/** Other relays this operator vouches for: wss:// URLs (ws:// only on localhost), at most 8. */
export function parseRelays(v) {
	return list(v).flatMap((s) => {
		try {
			const u = new URL(s);
			return u.protocol === "wss:" || (u.protocol === "ws:" && isLocal(u.hostname)) ? [u.href] : [];
		} catch {
			return [];
		}
	}).slice(0, 8);
}

/** Shirasaya was called Equinox: existing EQUINOX_* settings still apply when the SHIRASAYA_* one isn't set. */
export function withLegacyEnv(env) {
	const out = { ...env };
	for (const [k, v] of Object.entries(env)) {
		const name = k.startsWith("EQUINOX_") ? "SHIRASAYA_" + k.slice(8) : "";
		if (name && out[name] === undefined) out[name] = v;
	}
	return out;
}

export function loadConfig(raw = process.env) {
	const env = withLegacyEnv(raw);
	const production = env.NODE_ENV === "production";
	const adminToken = env.SHIRASAYA_ADMIN_TOKEN || "";
	return {
		version: "4.0.0",
		production,
		host: env.HOST || "0.0.0.0",
		port: int(env.PORT, 8080),
		publicUrl: env.SHIRASAYA_PUBLIC_URL || "",
		// Other Shirasaya sites whose pages may use this relay (for multi-server failover). Exact origins only.
		allowedOrigins: parseOrigins(env.SHIRASAYA_ALLOWED_ORIGINS),
		// Backup relays advertised to clients in /api/status.
		relays: parseRelays(env.SHIRASAYA_RELAYS),
		// Behind a TLS-terminating reverse proxy, trust X-Forwarded-* from it.
		trustProxy: bool(env.SHIRASAYA_TRUST_PROXY, false),
		// Redirect plain-HTTP requests to HTTPS (only meaningful with trustProxy behind TLS).
		forceHttps: bool(env.SHIRASAYA_FORCE_HTTPS, production),
		// Admin endpoints are disabled entirely unless a token of 24+ chars is configured.
		adminToken: adminToken.length >= 24 ? adminToken : "",
		adminTokenTooShort: adminToken.length > 0 && adminToken.length < 24,
		// Remote access: when set (32+ chars, from the launcher), requests that arrive through a
		// Cloudflare tunnel need a pairing cookie. See server/remote.js.
		remoteKey: (env.SHIRASAYA_REMOTE_KEY || "").length >= 32 ? env.SHIRASAYA_REMOTE_KEY : "",
		// Public remote access: the operator chose to let anyone with the tunnel address in, without
		// pairing. The relay's other limits (ports, private addresses, rates) still apply.
		remoteOpen: bool(env.SHIRASAYA_REMOTE_OPEN, false),
		// Per-IP limits.
		maxSocketsPerIp: int(env.SHIRASAYA_MAX_SOCKETS_PER_IP, 12),
		maxSocketsTotal: int(env.SHIRASAYA_MAX_SOCKETS_TOTAL, 2000),
		maxStreamsPerSocket: int(env.SHIRASAYA_MAX_STREAMS_PER_SOCKET, 256),
		httpRatePerMin: int(env.SHIRASAYA_HTTP_RATE_PER_MIN, 2400),
		idleSocketTimeoutMs: int(env.SHIRASAYA_IDLE_TIMEOUT_MS, 10 * 60_000),
		// Destination policy for the wisp relay.
		allowedPorts: list(env.SHIRASAYA_ALLOWED_PORTS).map(Number).filter(Boolean).length
			? list(env.SHIRASAYA_ALLOWED_PORTS).map(Number)
			: [80, 443],
		blockedHosts: list(env.SHIRASAYA_BLOCKED_HOSTS),
		// Folder of wallpaper videos and images served at /wallpapers/ (default: ./wallpapers). Not committed.
		wallpaperDir: env.SHIRASAYA_WALLPAPERS || "",
		dnsServers: list(env.SHIRASAYA_DNS_SERVERS),
		logLevel: env.SHIRASAYA_LOG_LEVEL || "warn",
		// Random per-process id so clients can detect a server restart.
		bootId: randomBytes(6).toString("hex"),
	};
}

// Runtime configuration, read once from environment variables. No machine-specific defaults.
import { randomBytes } from "node:crypto";
import { normalizeCode } from "./access.js";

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

export function loadConfig(env = process.env) {
	const production = env.NODE_ENV === "production";
	const adminToken = env.EQUINOX_ADMIN_TOKEN || "";
	const accessCode = normalizeCode(env.EQUINOX_ACCESS_CODE);
	return {
		version: "2.0.0",
		production,
		host: env.HOST || "0.0.0.0",
		port: int(env.PORT, 8080),
		publicUrl: env.EQUINOX_PUBLIC_URL || "",
		// Other Equinox sites whose pages may use this relay (for multi-server failover). Exact origins only.
		allowedOrigins: parseOrigins(env.EQUINOX_ALLOWED_ORIGINS),
		// Backup relays advertised to clients in /api/status.
		relays: parseRelays(env.EQUINOX_RELAYS),
		// Behind a TLS-terminating reverse proxy, trust X-Forwarded-* from it.
		trustProxy: bool(env.EQUINOX_TRUST_PROXY, false),
		// Redirect plain-HTTP requests to HTTPS (only meaningful with trustProxy behind TLS).
		forceHttps: bool(env.EQUINOX_FORCE_HTTPS, production),
		// Admin endpoints are disabled entirely unless a token of 24+ chars is configured.
		adminToken: adminToken.length >= 24 ? adminToken : "",
		adminTokenTooShort: adminToken.length > 0 && adminToken.length < 24,
		// When set, every page, API and relay connection needs the code first. Too short refuses to start.
		accessCode: accessCode.length >= 8 ? accessCode : "",
		accessCodeTooShort: accessCode.length > 0 && accessCode.length < 8,
		// Per-IP limits.
		maxSocketsPerIp: int(env.EQUINOX_MAX_SOCKETS_PER_IP, 12),
		maxSocketsTotal: int(env.EQUINOX_MAX_SOCKETS_TOTAL, 2000),
		maxStreamsPerSocket: int(env.EQUINOX_MAX_STREAMS_PER_SOCKET, 256),
		httpRatePerMin: int(env.EQUINOX_HTTP_RATE_PER_MIN, 2400),
		idleSocketTimeoutMs: int(env.EQUINOX_IDLE_TIMEOUT_MS, 10 * 60_000),
		// Destination policy for the wisp relay.
		allowedPorts: list(env.EQUINOX_ALLOWED_PORTS).map(Number).filter(Boolean).length
			? list(env.EQUINOX_ALLOWED_PORTS).map(Number)
			: [80, 443],
		blockedHosts: list(env.EQUINOX_BLOCKED_HOSTS),
		dnsServers: list(env.EQUINOX_DNS_SERVERS),
		logLevel: env.EQUINOX_LOG_LEVEL || "warn",
		// Random per-process id so clients can detect a server restart.
		bootId: randomBytes(6).toString("hex"),
	};
}

// Optional access code (EQUINOX_ACCESS_CODE). When set, nothing on this server works (pages, APIs,
// the relay) until a browser has entered the code; the browser then holds an HttpOnly cookie
// derived from the code, so changing the code signs every device out.
import { createHmac } from "node:crypto";
import { RateLimiter, tokenMatches } from "./security.js";

const COOKIE = "eqx_access";
const MAX_AGE = 30 * 86400;
/** Codes are compared without spaces, dashes or case, so "7kqm rx4d" matches "7KQM-RX4D". */
export const normalizeCode = (c) => String(c || "").replace(/[\s-]/g, "").toUpperCase();

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const page = (error) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Equinox is locked</title><link rel="icon" href="/favicon.svg"><style>
:root{color-scheme:dark}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#000;color:#e9e7e2;font:15px/1.5 system-ui,sans-serif}
main{width:min(360px,calc(100vw - 48px))}h1{font-size:22px;font-weight:600;margin:0 0 6px}p{margin:0 0 20px;color:#a3a09a}
input{box-sizing:border-box;width:100%;height:46px;padding:0 14px;border-radius:12px;border:1px solid #2c2b29;background:#0e0e0d;color:inherit;font:600 18px ui-monospace,monospace;letter-spacing:.12em;text-transform:uppercase}
input:focus{outline:2px solid #f3d9b1;outline-offset:2px}button{margin-top:12px;width:100%;height:44px;border:0;border-radius:12px;background:#f1efe9;color:#000;font:600 15px system-ui,sans-serif;cursor:pointer}
.err{color:#ffb4a1;margin:0 0 14px}</style></head><body><main><h1>Equinox is locked</h1>
<p>Enter the access code shown in Equinox Launcher on the computer running this server.</p>
${error ? `<p class="err" role="alert">${esc(error)}</p>` : ""}<form method="post" action="/unlock"><label for="c" style="position:absolute;left:-9999px">Access code</label>
<input id="c" name="code" autocomplete="off" autocapitalize="characters" spellcheck="false" required autofocus><button>Unlock</button></form></main></body></html>`;

export function accessGate(code, clientIp) {
	const want = normalizeCode(code);
	const value = createHmac("sha256", want).update("equinox-access-v1").digest("base64url");
	const attempts = new RateLimiter(10); // guesses per minute per address
	const cookieOf = (req) => /(?:^|;\s*)eqx_access=([^;]+)/.exec(req.headers.cookie || "")?.[1];
	const granted = (req) => tokenMatches(value, cookieOf(req));
	const html = (res, status, body, extra = {}) => res.writeHead(status, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", ...extra }).end(body);

	/** Answers the request itself (and returns true) unless the browser has unlocked. */
	function handle(req, res) {
		if (granted(req)) return false;
		const path = (req.url || "").split("?")[0];
		// Health is how the launcher sees the server; the admin API has its own bearer token.
		if (path === "/api/health" || path.startsWith("/api/admin/") || path === "/favicon.svg") return false;
		if (path === "/unlock" && req.method === "POST") {
			if (!attempts.take(clientIp(req))) {
				html(res, 429, page("Too many tries. Wait a minute, then enter the code again."), { "Retry-After": "60" });
				return true;
			}
			let body = "";
			req.on("data", (c) => {
				body += c;
				if (body.length > 2048) req.destroy();
			});
			req.on("end", () => {
				if (!tokenMatches(want, normalizeCode(new URLSearchParams(body).get("code")))) return html(res, 401, page("That code isn't right. Check the code in Equinox Launcher and try again."));
				const secure = String(req.headers.origin || "").startsWith("https:") || req.socket.encrypted ? "; Secure" : "";
				res.writeHead(303, { Location: "/", "Set-Cookie": `${COOKIE}=${value}; Path=/; Max-Age=${MAX_AGE}; HttpOnly; SameSite=Lax${secure}`, "Cache-Control": "no-store" }).end();
			});
			return true;
		}
		if (req.method === "GET" && (path === "/unlock" || /text\/html/.test(req.headers.accept || ""))) {
			if (path !== "/unlock") res.writeHead(303, { Location: "/unlock", "Cache-Control": "no-store" }).end();
			else html(res, 200, page(""));
			return true;
		}
		res.writeHead(401, { "Content-Type": "application/json", "Cache-Control": "no-store" }).end('{"error":"Locked: enter the access code first"}');
		return true;
	}
	return { granted, handle, stop: () => attempts.stop() };
}

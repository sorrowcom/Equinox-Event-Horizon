// Remote access through a Cloudflare tunnel, gated by device pairing.
//
// The launcher can publish this server at a public https://…trycloudflare.com address. Anyone on
// the internet could reach that address, so requests that came through Cloudflare must carry a
// pairing cookie. A device gets the cookie once, by opening the pairing link the launcher shows
// (/pair#<key>). The key travels in the URL fragment, which browsers never send to servers.
//
// "Came through Cloudflare" means the request has a CF-Connecting-IP header: Cloudflare sets it on
// every proxied request and a remote client can't remove it. Requests made on this computer or the
// local network don't have it and are unaffected, as before.
import { createHmac } from "node:crypto";
import { RateLimiter, tokenMatches } from "./security.js";

const COOKIE = "eqx_pair";
// Paths an unpaired device may load: the pairing page itself.
const OPEN = new Set(["/pair", "/pair.js", "/api/pair", "/favicon.svg"]);

const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pair this device · Equinox</title><link rel="icon" href="/favicon.svg"><style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#000;color:#c9ccd4;font:15px/1.55 system-ui,sans-serif}
main{max-width:420px;padding:32px;text-align:center}h1{color:#f3f1ec;font-weight:400;letter-spacing:.3em;font-size:20px;margin:18px 0 10px}
p{margin:8px 0}.err{color:#e5816f}img{width:56px;height:56px}
</style></head><body><main><img src="/favicon.svg" alt=""><h1>EQUINOX</h1><p id="msg">Pairing this device…</p></main><script src="/pair.js"></script></body></html>`;

const SCRIPT = `(async()=>{const m=document.getElementById("msg");const key=location.hash.slice(1);history.replaceState(null,"","/pair");
const fail=(t)=>{m.textContent=t;m.className="err"};
if(!key)return fail("This Equinox is private. Open the pairing link or scan the QR code shown in Equinox Launcher on the computer that runs it.");
try{const r=await fetch("/api/pair",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({key})});
if(r.ok){m.textContent="Paired. Opening Equinox…";location.replace("/");}
else fail(r.status===429?"Too many attempts. Wait a minute, then open the pairing link again.":"That pairing link is out of date. Get a new one from Equinox Launcher.");}
catch{fail("Couldn't reach the server. Check that Equinox Launcher is running, then try again.");}})();`;

const LOCKED = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Equinox</title></head><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#000;color:#c9ccd4;font:15px/1.55 system-ui,sans-serif"><main style="max-width:420px;padding:32px;text-align:center"><p>This Equinox is private.</p><p>Open the pairing link or scan the QR code shown in Equinox Launcher on the computer that runs it. You only need to do this once per device for each remote address.</p></main></body></html>`;

/** Null when remote access isn't configured: then nothing here applies. */
export function createRemoteGate(remoteKey) {
	if (!remoteKey) return null;
	const token = createHmac("sha256", remoteKey).update("equinox-pair-v1").digest("hex");
	const attempts = new RateLimiter(10);
	const cookieOf = (req) => {
		const m = /(?:^|;\s*)eqx_pair=([0-9a-f]{64})(?:;|$)/.exec(req.headers.cookie || "");
		return m ? m[1] : "";
	};
	return {
		viaTunnel: (req) => typeof req.headers["cf-connecting-ip"] === "string",
		paired: (req) => tokenMatches(token, cookieOf(req)),
		/** For the raw HTTP handler: true if the request was answered here (locked). */
		guard(req, res, pathname) {
			if (!this.viaTunnel(req) || OPEN.has(pathname) || this.paired(req)) return false;
			const html = (req.headers.accept || "").includes("text/html");
			res.writeHead(401, { "Content-Type": html ? "text/html; charset=utf-8" : "text/plain", "Cache-Control": "no-store" }).end(html ? LOCKED : "Pair this device first: open the pairing link from Equinox Launcher.");
			return true;
		},
		register(fastify, clientIp) {
			fastify.get("/pair", async (_req, reply) => reply.type("text/html; charset=utf-8").header("Cache-Control", "no-store").send(PAGE));
			fastify.get("/pair.js", async (_req, reply) => reply.type("text/javascript").header("Cache-Control", "no-store").send(SCRIPT));
			fastify.post("/api/pair", async (req, reply) => {
				if (!attempts.take(clientIp(req.raw))) return reply.code(429).send({ error: "Too many attempts" });
				if (!tokenMatches(remoteKey, String(req.body?.key || ""))) return reply.code(403).send({ error: "Wrong or expired pairing key" });
				reply.header("Set-Cookie", `${COOKIE}=${token}; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax`);
				return { ok: true };
			});
		},
	};
}

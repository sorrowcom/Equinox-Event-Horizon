// Remote access: runs Cloudflare's cloudflared. Either a "quick tunnel", which gives this computer's
// Shirasaya server a public https://<random>.trycloudflare.com address with no account, or a named
// tunnel the user created in their Cloudflare account for their own domain (they paste its token).
// Unless the user chose public access, the server only lets paired devices in (server/remote.js).
//
// cloudflared is downloaded on first use from Cloudflare's GitHub releases and kept only if its
// SHA-256 matches the one Cloudflare publishes in that release's notes.
const { spawn } = require("node:child_process");
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const RELEASES = "https://api.github.com/repos/cloudflare/cloudflared/releases/latest";
const PREFIX = "https://github.com/cloudflare/cloudflared/releases/download/";
const ASSET = process.platform === "win32" && process.arch === "x64" ? "cloudflared-windows-amd64.exe" : process.platform === "linux" && process.arch === "x64" ? "cloudflared-linux-amd64" : null;
const URL_RE = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/;

/** Finds the SHA-256 for `name` in release notes that list lines like "name: <64 hex>". */
function shaFromNotes(notes, name) {
	const m = new RegExp(`^\\s*${name.replace(/[.]/g, "\\.")}:\\s*([0-9a-f]{64})\\s*$`, "m").exec(notes || "");
	return m ? m[1] : null;
}

function createTunnel({ binDir, log, onChange }) {
	let proc = null;
	let status = { state: "off", url: "", error: "", port: null };
	const set = (patch) => {
		status = { ...status, ...patch };
		onChange(status);
	};

	async function binary() {
		if (!ASSET) {
			// macOS and Arm: use an installed cloudflared if there is one.
			for (const p of ["/opt/homebrew/bin/cloudflared", "/usr/local/bin/cloudflared", "/usr/bin/cloudflared"]) if (fs.existsSync(p)) return p;
			throw new Error("Install cloudflared first (on macOS: brew install cloudflared), then try again.");
		}
		const dest = path.join(binDir, ASSET);
		if (fs.existsSync(dest)) return dest;
		set({ state: "downloading", error: "" });
		log("Downloading cloudflared from Cloudflare's GitHub releases…");
		const r = await fetch(RELEASES, { headers: { Accept: "application/vnd.github+json", "User-Agent": "Shirasaya-Launcher" }, signal: AbortSignal.timeout(15000) });
		if (!r.ok) throw new Error(`GitHub returned ${r.status} while looking up cloudflared.`);
		const rel = await r.json();
		const asset = (rel.assets || []).find((a) => a.name === ASSET);
		const expected = shaFromNotes(rel.body, ASSET);
		if (!asset || !asset.browser_download_url.startsWith(PREFIX)) throw new Error("Couldn't find cloudflared for this system in Cloudflare's latest release.");
		if (!expected) throw new Error("Cloudflare's release notes have no checksum for cloudflared, so it can't be verified. Nothing was installed.");
		const res = await fetch(asset.browser_download_url, { signal: AbortSignal.timeout(10 * 60_000) });
		if (!res.ok) throw new Error(`Downloading cloudflared failed (${res.status}).`);
		const buf = Buffer.from(await res.arrayBuffer());
		const actual = createHash("sha256").update(buf).digest("hex");
		if (actual !== expected) throw new Error("The cloudflared download didn't match Cloudflare's published SHA-256, so it was discarded. Try again later.");
		fs.mkdirSync(binDir, { recursive: true });
		fs.writeFileSync(dest + ".part", buf, { mode: 0o755 });
		fs.renameSync(dest + ".part", dest);
		log(`cloudflared ${rel.tag_name} verified (SHA-256 ${actual.slice(0, 12)}…) and saved.`);
		return dest;
	}

	/** own: { token, host } to run the user's named tunnel for their domain; otherwise a quick tunnel. */
	async function start(port, own = null) {
		if (proc) return;
		try {
			const bin = await binary();
			set({ state: "starting", url: "", error: "", port });
			// The token goes in the environment, not the command line, so other programs can't read it from the process list.
			const p = own
				? spawn(bin, ["tunnel", "--no-autoupdate", "run"], { stdio: ["ignore", "pipe", "pipe"], windowsHide: true, env: { ...process.env, TUNNEL_TOKEN: own.token } })
				: spawn(bin, ["tunnel", "--no-autoupdate", "--url", `http://127.0.0.1:${port}`], { stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
			proc = p;
			const read = (d) => {
				for (const line of String(d).split("\n")) {
					const m = own ? (/Registered tunnel connection/.test(line) ? [own.host] : null) : URL_RE.exec(line);
					if (m && status.url !== m[0]) {
						set({ state: "online", url: m[0] });
						log(`Remote access is on at ${m[0]}`);
					}
					if (/\bERR\b/.test(line)) log(`cloudflared: ${line.trim()}`, "warn");
				}
			};
			p.stdout.on("data", read);
			p.stderr.on("data", read);
			p.on("error", (e) => set({ state: "error", error: `cloudflared couldn't start: ${e.message}` }));
			p.on("exit", (code) => {
				if (proc !== p) return;
				proc = null;
				if (status.state === "stopping") return set({ state: "off", url: "", port: null });
				set({ state: "error", url: "", error: `The tunnel closed (cloudflared exited with code ${code}). Check your internet connection, then turn remote access on again.` });
			});
			// A quick tunnel normally reports its address within a few seconds.
			setTimeout(() => {
				if (proc === p && status.state === "starting") log("Still waiting for Cloudflare to assign an address…", "warn");
			}, 20000);
		} catch (e) {
			set({ state: "error", error: e.message || String(e) });
			log(`Remote access: ${e.message || e}`, "error");
		}
	}

	function stop() {
		if (!proc) return set({ state: "off", url: "", error: "", port: null });
		set({ state: "stopping" });
		proc.kill();
	}

	return { start, stop, status: () => status, running: () => !!proc };
}

module.exports = { createTunnel, shaFromNotes };

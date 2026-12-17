// Shirasaya Launcher main process: supervises the Shirasaya server (run on Electron's own Node via
// ELECTRON_RUN_AS_NODE), restarts it after crashes, and feeds status, stats and logs to the UI.
const { app, BrowserWindow, ipcMain, shell, Tray, Menu, nativeImage, clipboard } = require("electron");
const { fork } = require("node:child_process");
const { randomBytes, createHash } = require("node:crypto");
const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const { createTunnel } = require("./tunnel");

const REPO = "sorrowcom/Equinox-Event-Horizon";
const VERSION = app.getVersion();

// Portable mode: a folder named "Shirasaya Data" next to the portable exe holds all settings, logs and
// wallpapers, so the launcher leaves nothing behind on the computer. Without it, AppData is used.
// Shirasaya was called Equinox: its "Equinox Data" and AppData "Equinox Launcher" folders keep working,
// so nobody loses settings, wallpapers, the pairing key or the dashboard token.
const exeDir = process.env.PORTABLE_EXECUTABLE_DIR || "";
const portableDir = exeDir ? [path.join(exeDir, "Shirasaya Data"), path.join(exeDir, "Equinox Data")].find((d) => fs.existsSync(d)) : "";
const legacyDir = path.join(app.getPath("appData"), "Equinox Launcher");
if (portableDir) app.setPath("userData", portableDir);
// Electron creates the new folder by itself at startup, so check for our settings file, not the folder.
else if (!app.commandLine.hasSwitch("user-data-dir") && !fs.existsSync(path.join(app.getPath("userData"), "settings.json")) && fs.existsSync(path.join(legacyDir, "settings.json"))) app.setPath("userData", legacyDir);

if (!app.requestSingleInstanceLock()) app.quit();

const userDir = app.getPath("userData");
const settingsFile = path.join(userDir, "settings.json");
const logDir = path.join(userDir, "logs");
const wallDir = path.join(userDir, "wallpapers");
const DEFAULTS = { port: 8080, lan: false, httpsUrl: "", autoStart: true, openOnStart: false, closeToTray: true, checkUpdates: true, autoRestart: true, channel: "stable", remotePublic: false, ownDomain: "", profiles: [] };
const backupDir = path.join(userDir, "config-backups");

function loadSettings() {
	try {
		return { ...DEFAULTS, ...JSON.parse(fs.readFileSync(settingsFile, "utf8")) };
	} catch {
		return { ...DEFAULTS };
	}
}
// No settings file yet means this is the first launch: the UI shows a short welcome.
let firstRun = !fs.existsSync(settingsFile);
let settings = loadSettings();
settings = { ...DEFAULTS, ...cleanSettings(settings) };
// Every save keeps a timestamped copy (the last 10), so a bad change can be undone.
function saveSettings() {
	const json = JSON.stringify(settings, null, 2);
	fs.writeFileSync(settingsFile, json);
	try {
		fs.mkdirSync(backupDir, { recursive: true });
		fs.writeFileSync(path.join(backupDir, `settings-${Date.now()}.json`), json);
		for (const f of listBackups().slice(10)) fs.rmSync(path.join(backupDir, f.file));
	} catch {}
}
function listBackups() {
	try {
		return fs
			.readdirSync(backupDir)
			.filter((f) => /^settings-\d+\.json$/.test(f))
			.map((f) => ({ file: f, at: Number(f.slice(9, -5)) }))
			.sort((a, b) => b.at - a.at);
	} catch {
		return [];
	}
}
/** Keeps only known keys with valid values, whatever the source (UI, profile or backup file). */
function cleanSettings(patch) {
	const clean = {};
	if (Number.isInteger(patch.port) && patch.port >= 1024 && patch.port <= 65535) clean.port = patch.port;
	for (const k of ["lan", "autoStart", "openOnStart", "closeToTray", "checkUpdates", "autoRestart"]) if (typeof patch[k] === "boolean") clean[k] = patch[k];
	if (patch.channel === "stable" || patch.channel === "experimental") clean.channel = patch.channel;
	if (typeof patch.remotePublic === "boolean") clean.remotePublic = patch.remotePublic;
	if (patch.ownDomain === "") clean.ownDomain = "";
	else if (typeof patch.ownDomain === "string") {
		try {
			const u = new URL(/^https?:\/\//.test(patch.ownDomain.trim()) ? patch.ownDomain.trim() : `https://${patch.ownDomain.trim()}`);
			if (u.hostname.includes(".")) clean.ownDomain = `https://${u.hostname}`;
		} catch {}
	}
	if (patch.httpsUrl === "") clean.httpsUrl = "";
	else if (typeof patch.httpsUrl === "string") {
		try {
			const u = new URL(patch.httpsUrl.trim());
			if (u.protocol === "https:") clean.httpsUrl = u.origin;
		} catch {}
	}
	if (Array.isArray(patch.profiles))
		clean.profiles = patch.profiles
			.filter((p) => p && typeof p.name === "string" && Number.isInteger(p.port) && p.port >= 1024 && p.port <= 65535)
			.slice(0, 12)
			.map((p) => ({ name: p.name.slice(0, 40), port: p.port, lan: p.lan === true }));
	return clean;
}

// Packaged: resources/server. Development: launcher/resources/server (npm run prepare-server).
const serverRoot = app.isPackaged ? path.join(process.resourcesPath, "server") : path.join(__dirname, "..", "resources", "server");
const serverEntry = path.join(serverRoot, "server", "index.js");

// ---- logs: in-memory ring for the UI plus a size-capped file ----
const LOG_MAX = 1500;
const logs = [];
fs.mkdirSync(logDir, { recursive: true });
const logFile = path.join(logDir, "server.log");
try {
	if (fs.statSync(logFile).size > 2 * 1024 * 1024) fs.renameSync(logFile, logFile + ".1");
} catch {}
const logStream = fs.createWriteStream(logFile, { flags: "a" });
function log(line, level = "info") {
	const entry = { t: Date.now(), level, line: String(line).replace(/\s+$/, "") };
	if (!entry.line) return;
	logs.push(entry);
	if (logs.length > LOG_MAX) logs.shift();
	logStream.write(`${new Date(entry.t).toISOString()} ${level.toUpperCase()} ${entry.line}\n`);
	send("log", entry);
}

// ---- server supervision ----
let child = null;
let state = "stopped"; // stopped | starting | running | stopping | crashed
let port = null;
let startedAt = 0;
let lastError = "";
let wantRunning = false;
let crashes = [];
let restartTimer = null;
let adminToken = randomBytes(24).toString("base64url");

// ---- remote access: a Cloudflare quick tunnel plus device pairing ----
// The pairing key lives in its own file so settings backups and profiles never carry it.
const remoteKeyFile = path.join(userDir, "remote-key");
function loadRemoteKey(fresh = false) {
	try {
		if (!fresh) {
			const k = fs.readFileSync(remoteKeyFile, "utf8").trim();
			if (/^[0-9a-f]{64}$/.test(k)) return k;
		}
	} catch {}
	const k = randomBytes(32).toString("hex");
	fs.mkdirSync(userDir, { recursive: true });
	fs.writeFileSync(remoteKeyFile, k, { mode: 0o600 });
	return k;
}
let remoteKey = loadRemoteKey();
// The token for the user's own Cloudflare tunnel is a secret: its own file, never in settings or backups.
const tunnelTokenFile = path.join(userDir, "tunnel-token");
const readToken = () => {
	try {
		return fs.readFileSync(tunnelTokenFile, "utf8").trim();
	} catch {
		return "";
	}
};
const ownTunnel = () => (settings.ownDomain && readToken() ? { token: readToken(), host: settings.ownDomain } : null);
const tunnel = createTunnel({ binDir: path.join(userDir, "bin"), log: (l, lvl) => log(l, lvl), onChange: () => (send("state", snapshot()), updateTray()) });
function remoteInfo() {
	const t = tunnel.status();
	const base = { state: t.state, error: t.error, public: settings.remotePublic, hasToken: !!readToken() };
	if (t.state !== "online") return base;
	return { ...base, url: t.url, pairUrl: settings.remotePublic ? "" : `${t.url}/pair#${remoteKey}` };
}

function setState(s, err = "") {
	state = s;
	if (err) lastError = err;
	if (s === "running") lastError = "";
	// Keep the tunnel pointed at the server if it came back on another port.
	if (s === "running" && tunnel.running() && tunnel.status().port !== port) tunnel.stop(), setTimeout(() => tunnel.start(port, ownTunnel()), 500);
	send("state", snapshot());
	updateTray();
}

function snapshot() {
	return { state, port, pid: child?.pid ?? null, startedAt, lastError, settings, urls: urls(), version: VERSION, serverPresent: fs.existsSync(serverEntry), firstRun, portable: !!portableDir && userDir === portableDir, dataDir: userDir, remote: remoteInfo() };
}

function urls() {
	if (!port) return [];
	const list = [{ label: "This computer", url: `http://localhost:${port}`, works: true }];
	if (settings.httpsUrl) list.push({ label: "Your devices (HTTPS)", url: settings.httpsUrl, works: true });
	if (settings.lan) {
		for (const n of Object.values(os.networkInterfaces()).flat()) {
			if (n && n.family === "IPv4" && !n.internal) list.push({ label: "Local network (the proxy needs HTTPS)", url: `http://${n.address}:${port}`, works: false });
		}
	}
	return list;
}

/** True if something already accepts connections on the port (a bind test alone misses servers on 0.0.0.0 on Windows). */
function portAnswers(p) {
	return new Promise((resolve) => {
		const c = net.connect({ port: p, host: "127.0.0.1" });
		const done = (v) => (c.destroy(), resolve(v));
		c.setTimeout(400, () => done(false));
		c.once("connect", () => done(true));
		c.once("error", () => done(false));
	});
}

async function portFree(p, host) {
	if (await portAnswers(p)) return false;
	return bindable(p, host);
}
function bindable(p, host) {
	return new Promise((resolve) => {
		const s = net.createServer();
		s.once("error", () => resolve(false));
		s.once("listening", () => s.close(() => resolve(true)));
		s.listen(p, host);
	});
}

async function findPort(from, host) {
	for (let p = from; p < from + 20; p++) if (await portFree(p, host)) return p;
	return null;
}

async function start() {
	if (child) return;
	clearTimeout(restartTimer);
	wantRunning = true;
	if (!fs.existsSync(serverEntry)) return setState("crashed", "Server files are missing from this installation. Reinstall Shirasaya Launcher.");
	setState("starting");
	const host = settings.lan ? "0.0.0.0" : "127.0.0.1";
	const p = await findPort(settings.port, host);
	if (!p) return setState("crashed", `Ports ${settings.port}–${settings.port + 19} are all in use. Choose another port in Settings.`);
	if (p !== settings.port) log(`Port ${settings.port} is in use; using ${p} instead.`, "warn");
	adminToken = randomBytes(24).toString("base64url");
	const access = settings.httpsUrl ? { SHIRASAYA_PUBLIC_URL: settings.httpsUrl } : {};
	fs.mkdirSync(wallDir, { recursive: true });
	child = fork(serverEntry, [], {
		cwd: serverRoot,
		stdio: ["ignore", "pipe", "pipe", "ipc"],
		env: { ...process.env, ELECTRON_RUN_AS_NODE: "1", NODE_ENV: "production", PORT: String(p), HOST: host, SHIRASAYA_ADMIN_TOKEN: adminToken, SHIRASAYA_LOG_LEVEL: "warn", SHIRASAYA_FORCE_HTTPS: "false", SHIRASAYA_WALLPAPERS: wallDir, SHIRASAYA_REMOTE_KEY: remoteKey, SHIRASAYA_REMOTE_OPEN: String(settings.remotePublic), ...access },
	});
	const proc = child;
	proc.stdout.on("data", (d) => String(d).split("\n").forEach((l) => log(l)));
	proc.stderr.on("data", (d) => String(d).split("\n").forEach((l) => log(l, "error")));
	proc.on("message", (m) => {
		if (m && m.type === "ready") {
			port = m.port;
			startedAt = Date.now();
			setState("running");
			if (settings.openOnStart && !openedOnce) {
				openedOnce = true;
				shell.openExternal(`http://localhost:${port}`);
			}
		}
	});
	proc.on("exit", (code, signal) => {
		if (child === proc) child = null;
		port = null;
		if (!wantRunning) return setState("stopped");
		if (!settings.autoRestart) {
			wantRunning = false;
			log(`Server exited unexpectedly (${signal || `code ${code}`}). Automatic restart is off.`, "error");
			return setState("crashed", "The server stopped unexpectedly. Automatic restart is off; start it again when you're ready.");
		}
		// Unexpected exit: restart with backoff, give up after 5 crashes in 2 minutes.
		const now = Date.now();
		crashes = crashes.filter((t) => now - t < 120_000).concat(now);
		log(`Server exited unexpectedly (${signal || `code ${code}`}).`, "error");
		if (crashes.length >= 5) {
			wantRunning = false;
			return setState("crashed", "The server crashed 5 times in 2 minutes. Check the logs, then start it again.");
		}
		const delay = Math.min(30_000, 1000 * 2 ** (crashes.length - 1));
		setState("crashed", `Server stopped unexpectedly. Restarting in ${Math.round(delay / 1000)}s.`);
		restartTimer = setTimeout(start, delay);
	});
}
let openedOnce = false;

/** Stops the server. A restart keeps the tunnel (and so its address) open. */
function stop(keepTunnel = false) {
	wantRunning = false;
	clearTimeout(restartTimer);
	if (keepTunnel !== true) tunnel.stop();
	if (!child) return Promise.resolve(setState("stopped"));
	setState("stopping");
	const proc = child;
	return new Promise((resolve) => {
		const kill = setTimeout(() => proc.kill("SIGKILL"), 6000);
		proc.once("exit", () => {
			clearTimeout(kill);
			resolve();
		});
		try {
			proc.send({ type: "shutdown" });
		} catch {
			proc.kill();
		}
	});
}

async function restart() {
	await stop(true);
	crashes = [];
	await start();
}

// ---- stats: server-reported numbers, CPU % from the delta of cumulative cpuUsage ----
let lastCpu = null;
async function pollStats() {
	if (state !== "running" || !port) return;
	try {
		const ctl = AbortSignal.timeout(2500);
		const [h, s] = await Promise.all([
			fetch(`http://127.0.0.1:${port}/api/health`, { signal: ctl }),
			fetch(`http://127.0.0.1:${port}/api/admin/stats`, { headers: { Authorization: `Bearer ${adminToken}` }, signal: ctl }),
		]);
		const stats = await s.json();
		const cpuTotal = stats.cpu.user + stats.cpu.system;
		let cpuPct = null;
		if (lastCpu) cpuPct = Math.max(0, (cpuTotal - lastCpu.v) / ((Date.now() - lastCpu.t) * 1000)) * 100;
		lastCpu = { v: cpuTotal, t: Date.now() };
		send("stats", { healthy: h.ok, cpuPct, ...stats });
	} catch (e) {
		send("stats", { healthy: false, error: String(e.message || e) });
	}
}

// ---- updates: compares against GitHub Releases. Stable sees full releases only; experimental
// also sees pre-releases. Nothing is downloaded until the user asks. ----
async function latestRelease() {
	const exp = settings.channel === "experimental";
	const r = await fetch(`https://api.github.com/repos/${REPO}/releases${exp ? "?per_page=10" : "/latest"}`, { headers: { Accept: "application/vnd.github+json", "User-Agent": "Shirasaya-Launcher" }, signal: AbortSignal.timeout(10000) });
	if (!r.ok) throw new Error(`GitHub returned ${r.status}`);
	const body = await r.json();
	const rel = exp ? body.find((x) => !x.draft) : body;
	if (!rel) throw new Error("No releases were found.");
	return rel;
}
async function checkUpdate() {
	try {
		const rel = await latestRelease();
		const latest = String(rel.tag_name || "").replace(/^v/, "");
		return { ok: true, current: VERSION, latest, newer: newer(latest, VERSION), url: rel.html_url, prerelease: !!rel.prerelease };
	} catch (e) {
		return { ok: false, error: String(e.message || e) };
	}
}
// Downloads the release file for this platform and its SHA256SUMS, and keeps the file only if the
// hash matches. It is shown in its folder; the launcher never runs it.
async function downloadUpdate() {
	const rel = await latestRelease();
	const pattern = process.platform === "win32" ? (process.env.PORTABLE_EXECUTABLE_DIR ? /-portable-x64\.exe$/ : /-setup-x64\.exe$/) : process.platform === "darwin" ? /\.dmg$/ : /\.AppImage$/;
	const assets = rel.assets || [];
	const asset = assets.find((a) => pattern.test(a.name));
	const sums = assets.find((a) => /^SHA256SUMS/.test(a.name));
	if (!asset) throw new Error("This release has no file for your system.");
	if (!sums) throw new Error("This release has no SHA256SUMS file, so the download can't be verified.");
	// Both names, so the repository can be renamed to Shirasaya once most people run 5.0 or later.
	const ours = (u) => [REPO, "sorrowcom/Shirasaya"].some((r) => u.startsWith(`https://github.com/${r}/releases/download/`));
	if (!ours(asset.browser_download_url) || !ours(sums.browser_download_url)) throw new Error("Unexpected download address. Nothing was downloaded.");
	if (!/^[\w.-]+$/.test(asset.name)) throw new Error("Unexpected file name. Nothing was downloaded.");
	const sumText = await (await fetch(sums.browser_download_url, { signal: AbortSignal.timeout(15000) })).text();
	const line = sumText.split(/\r?\n/).find((l) => l.trim().endsWith(asset.name));
	const expected = line?.trim().split(/\s+/)[0]?.toLowerCase();
	if (!expected || !/^[0-9a-f]{64}$/.test(expected)) throw new Error(`SHA256SUMS has no entry for ${asset.name}.`);
	const res = await fetch(asset.browser_download_url, { signal: AbortSignal.timeout(15 * 60_000) });
	if (!res.ok) throw new Error(`Download failed (${res.status}).`);
	const buf = Buffer.from(await res.arrayBuffer());
	const actual = createHash("sha256").update(buf).digest("hex");
	if (actual !== expected) throw new Error("The download didn't match its published SHA-256 checksum, so it was discarded. Try again later.");
	const dest = path.join(app.getPath("downloads"), asset.name);
	fs.writeFileSync(dest, buf);
	shell.showItemInFolder(dest);
	log(`Downloaded ${asset.name}; SHA-256 matches the release's SHA256SUMS.`);
	return { file: dest, sha256: actual };
}

function newer(a, b) {
	const pa = a.split(".").map(Number), pb = b.split(".").map(Number);
	for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
	return false;
}

// ---- window and tray ----
let win = null;
let tray = null;
let quitting = false;
function send(ch, data) {
	if (win && !win.isDestroyed()) win.webContents.send(ch, data);
}

function createWindow() {
	win = new BrowserWindow({
		width: 940,
		height: 720,
		minWidth: 720,
		minHeight: 560,
		backgroundColor: "#060608",
		title: "Shirasaya Launcher",
		icon: path.join(__dirname, "..", "build", "icon.png"),
		autoHideMenuBar: true,
		show: false,
		webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true, nodeIntegration: false },
	});
	win.loadFile(path.join(__dirname, "..", "ui", "index.html"));
	win.once("ready-to-show", () => win.show());
	win.on("close", (e) => {
		if (!quitting && settings.closeToTray && tray) {
			e.preventDefault();
			win.hide();
		}
	});
	// The UI never navigates; links open in the user's browser.
	win.webContents.setWindowOpenHandler(({ url }) => {
		if (/^https?:\/\//.test(url)) shell.openExternal(url);
		return { action: "deny" };
	});
	win.webContents.on("will-navigate", (e) => e.preventDefault());
}

function updateTray() {
	if (!tray) return;
	const running = state === "running";
	tray.setToolTip(`Shirasaya Launcher: ${state}${running ? ` on port ${port}` : ""}`);
	tray.setContextMenu(Menu.buildFromTemplate([
		{ label: running ? `Running on port ${port}` : `Server ${state}`, enabled: false },
		{ type: "separator" },
		{ label: "Open Shirasaya", enabled: running, click: () => shell.openExternal(`http://localhost:${port}`) },
		{ label: "Show launcher", click: () => (win ? win.show() : createWindow()) },
		{ label: running ? "Stop server" : "Start server", click: () => (running ? stop() : start()) },
		{ label: "Restart server", enabled: running, click: restart },
		{ label: tunnel.status().state === "online" ? "Turn off remote access" : "Turn on remote access", enabled: running || tunnel.running(), click: () => (tunnel.running() ? tunnel.stop() : tunnel.start(port, ownTunnel())) },
		{ type: "separator" },
		{ label: "Quit", click: () => app.quit() },
	]));
}

ipcMain.handle("snapshot", () => snapshot());
ipcMain.handle("logs", () => logs);
ipcMain.handle("start", () => start());
ipcMain.handle("stop", () => stop());
ipcMain.handle("restart", () => restart());
ipcMain.handle("open", () => port && shell.openExternal(`http://localhost:${port}`));
ipcMain.handle("copy", (_e, text) => clipboard.writeText(String(text)));
ipcMain.handle("openLogs", () => shell.openPath(logDir));
ipcMain.handle("openWallpapers", () => (fs.mkdirSync(wallDir, { recursive: true }), shell.openPath(wallDir)));
ipcMain.handle("openUrl", (_e, url) => /^https:\/\/github\.com\//.test(url) && shell.openExternal(url));
ipcMain.handle("checkUpdate", () => checkUpdate());
ipcMain.handle("downloadUpdate", async () => {
	try {
		return { ok: true, ...(await downloadUpdate()) };
	} catch (e) {
		log(`Update download: ${e.message || e}`, "warn");
		return { ok: false, error: String(e.message || e) };
	}
});
ipcMain.handle("copyToken", () => (clipboard.writeText(adminToken), true));
ipcMain.handle("copyLogs", () => (clipboard.writeText(logs.map((l) => `${new Date(l.t).toISOString()} ${l.level.toUpperCase()} ${l.line}`).join("\n")), true));
ipcMain.handle("listBackups", () => listBackups());
ipcMain.handle("restoreBackup", (_e, file) => {
	if (typeof file !== "string" || !/^settings-\d+\.json$/.test(file)) return { ok: false };
	try {
		const data = JSON.parse(fs.readFileSync(path.join(backupDir, file), "utf8"));
		settings = { ...DEFAULTS, ...cleanSettings(data) };
		saveSettings();
		send("state", snapshot());
		return { ok: true, needsRestart: state === "running" };
	} catch {
		return { ok: false };
	}
});
ipcMain.handle("saveProfile", (_e, name) => {
	const n = String(name || "").trim().slice(0, 40);
	if (!n) return false;
	settings.profiles = [...settings.profiles.filter((p) => p.name !== n), { name: n, port: settings.port, lan: settings.lan }].slice(-12);
	saveSettings();
	send("state", snapshot());
	return true;
});
ipcMain.handle("deleteProfile", (_e, name) => {
	settings.profiles = settings.profiles.filter((p) => p.name !== name);
	saveSettings();
	send("state", snapshot());
});
ipcMain.handle("applyProfile", async (_e, name) => {
	const p = settings.profiles.find((x) => x.name === name);
	if (!p) return false;
	const changed = p.port !== settings.port || p.lan !== settings.lan;
	settings = { ...settings, port: p.port, lan: p.lan };
	saveSettings();
	send("state", snapshot());
	if (changed && state === "running") await restart();
	return true;
});
ipcMain.handle("dismissWelcome", () => {
	firstRun = false;
	saveSettings();
	send("state", snapshot());
});
// Puts every setting back to its default. The current settings are kept as a backup first.
ipcMain.handle("resetSettings", async () => {
	saveSettings();
	const restartNeeded = settings.port !== DEFAULTS.port || settings.lan !== DEFAULTS.lan || settings.httpsUrl !== DEFAULTS.httpsUrl;
	settings = { ...DEFAULTS, profiles: [] };
	saveSettings();
	send("state", snapshot());
	return { needsRestart: restartNeeded && state === "running" };
});
ipcMain.handle("openData", () => shell.openPath(userDir));
ipcMain.handle("remoteOn", async () => {
	if (state !== "running" || !port) return { ok: false, error: "Start the server first." };
	await tunnel.start(port, ownTunnel());
	return { ok: true };
});
ipcMain.handle("remoteOff", () => tunnel.stop());
ipcMain.handle("setTunnelToken", (_e, token) => {
	const t = String(token || "").trim();
	// Cloudflare tunnel tokens are long base64 strings; refuse anything else.
	if (t && !/^[A-Za-z0-9+/=_-]{60,4096}$/.test(t)) return { ok: false, error: "That doesn't look like a Cloudflare tunnel token. Copy it again from the tunnel's install command (the long text after --token)." };
	if (t) fs.writeFileSync(tunnelTokenFile, t, { mode: 0o600 });
	else fs.rmSync(tunnelTokenFile, { force: true });
	send("state", snapshot());
	return { ok: true };
});
ipcMain.handle("copyPairLink", () => {
	const r = remoteInfo();
	if (r.pairUrl) clipboard.writeText(r.pairUrl);
	return !!r.pairUrl;
});
// A new key signs every paired device out. The server reads the key at start, so it restarts.
ipcMain.handle("unpairAll", async () => {
	remoteKey = loadRemoteKey(true);
	log("All remote devices were unpaired.");
	if (state === "running") await restart();
	else send("state", snapshot());
});
ipcMain.handle("setSettings", async (_e, patch) => {
	const clean = cleanSettings(patch);
	delete clean.profiles;
	const needsRestart = ("port" in clean && clean.port !== settings.port) || ("lan" in clean && clean.lan !== settings.lan) || ("httpsUrl" in clean && clean.httpsUrl !== settings.httpsUrl);
	const accessChanged = "remotePublic" in clean && clean.remotePublic !== settings.remotePublic;
	settings = { ...settings, ...clean };
	saveSettings();
	send("state", snapshot());
	// Who may use the tunnel is decided when the server starts, so apply it now (the tunnel stays up).
	if (accessChanged && state === "running") await restart();
	return { needsRestart: needsRestart && state === "running" };
});

app.on("second-instance", () => {
	if (!win) createWindow();
	win.show();
	win.focus();
});

app.whenReady().then(() => {
	createWindow();
	const icon = nativeImage.createFromPath(path.join(__dirname, "..", "build", "icon.png")).resize({ width: 16, height: 16 });
	tray = new Tray(icon);
	tray.on("click", () => (win ? win.show() : createWindow()));
	updateTray();
	log(`Shirasaya Launcher ${VERSION} (Electron ${process.versions.electron}, Node ${process.versions.node})`);
	if (settings.autoStart) start();
	setInterval(pollStats, 2000);
});

app.on("before-quit", async (e) => {
	if (quitting) return;
	quitting = true;
	if (child) {
		e.preventDefault();
		await stop();
		app.quit();
	}
});
app.on("window-all-closed", () => {
	if (!tray || !settings.closeToTray) app.quit();
});
process.on("uncaughtException", (err) => log(`Launcher error: ${err.stack || err}`, "error"));

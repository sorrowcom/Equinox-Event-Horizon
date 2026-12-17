const $ = (id) => document.getElementById(id);
const api = window.launcher;
let snap = null;

const LABEL = { stopped: "Server stopped", starting: "Starting server…", running: "Server running", stopping: "Stopping…", crashed: "Server stopped unexpectedly" };

function fmtUptime(s) {
	if (s == null) return "–";
	const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
	return h ? `${h}h ${m}m` : m ? `${m}m ${s % 60}s` : `${s}s`;
}
const fmtMB = (b) => `${(b / 1048576).toFixed(0)} MB`;
document.querySelectorAll(".word span").forEach((el, i) => el.style.setProperty("--d", `${i * 0.045}s`));

// Graphs: the last 90 samples (3 minutes at the 2-second poll), drawn as a line over a soft fill.
const series = { gCpu: [], gMem: [], gConn: [] };
function plot(id, v) {
	const a = series[id];
	a.push(v);
	if (a.length > 90) a.shift();
	const max = Math.max(1e-9, ...a) * 1.15;
	const pts = a.map((y, i) => `${((i / Math.max(1, a.length - 1)) * 100).toFixed(2)},${(28 - (y / max) * 26).toFixed(2)}`);
	const svg = $(id);
	svg.replaceChildren();
	if (a.length < 2) return;
	const ns = "http://www.w3.org/2000/svg";
	const area = document.createElementNS(ns, "path");
	area.setAttribute("class", "a");
	area.setAttribute("d", `M${pts.join("L")}L100,28L0,28Z`);
	const line = document.createElementNS(ns, "path");
	line.setAttribute("class", "l");
	line.setAttribute("d", `M${pts.join("L")}`);
	svg.append(area, line);
}

function renderState(s) {
	snap = s;
	$("ver").textContent = `v${s.version}`;
	$("dot").dataset.s = s.state;
	$("stateText").textContent = LABEL[s.state] || s.state;
	const d = $("stateDetail");
	d.classList.toggle("err", !!s.lastError);
	d.textContent = s.lastError || (s.state === "running" ? `Listening on port ${s.port}${s.settings.lan ? " (local network)" : " (this computer only)"}` : s.state === "stopped" ? "Start it to use Shirasaya in your browser." : "");
	const running = s.state === "running";
	$("open").disabled = !running;
	$("toggle").textContent = running || s.state === "starting" ? "Stop server" : "Start server";
	$("toggle").disabled = s.state === "stopping";
	$("restart").disabled = !running;
	if (!running) for (const k of ["mHealth", "mUptime", "mCpu", "mMem", "mConn"]) $(k).textContent = "–";
	if (!running) for (const k of Object.keys(series)) (series[k].length = 0), $(k).replaceChildren();
	$("copyToken").disabled = !running;
	const prof = $("profile");
	prof.hidden = !s.settings.profiles.length;
	prof.replaceChildren(new Option("Custom", ""), ...s.settings.profiles.map((p) => new Option(`${p.name} (port ${p.port}${p.lan ? ", network" : ""})`, p.name)));
	const match = s.settings.profiles.find((p) => p.port === s.settings.port && p.lan === s.settings.lan);
	prof.value = match ? match.name : "";
	const list = $("profiles");
	list.replaceChildren(
		...s.settings.profiles.map((p) => {
			const li = document.createElement("li");
			const name = document.createElement("span");
			name.textContent = `${p.name}: port ${p.port}${p.lan ? ", local network" : ""}`;
			const del = document.createElement("button");
			del.className = "ghost";
			del.textContent = "Delete";
			del.onclick = () => api.deleteProfile(p.name);
			li.append(name, del);
			return li;
		}),
	);

	const ul = $("urls");
	ul.replaceChildren();
	if (!s.urls.length) {
		const li = document.createElement("li");
		li.className = "empty";
		li.textContent = "Available once the server is running.";
		ul.append(li);
	}
	for (const u of s.urls) {
		const li = document.createElement("li");
		const lbl = document.createElement("span");
		lbl.className = "lbl";
		lbl.textContent = u.label;
		const code = document.createElement("code");
		code.textContent = u.url;
		const b = document.createElement("button");
		b.className = "ghost";
		b.textContent = "Copy";
		b.onclick = async () => {
			await api.copy(u.url);
			b.textContent = "Copied";
			setTimeout(() => (b.textContent = "Copy"), 1200);
		};
		li.append(lbl, code, b);
		ul.append(li);
	}

	const st = s.settings;
	if (document.activeElement !== $("port")) $("port").value = st.port;
	if (document.activeElement !== $("httpsUrl")) $("httpsUrl").value = st.httpsUrl || "";
	$("httpsUrl").onchange = () => saveSetting({ httpsUrl: $("httpsUrl").value.trim() });
	for (const k of ["lan", "autoStart", "openOnStart", "closeToTray", "checkUpdates", "autoRestart"]) $(k).checked = st[k];
	$("channel").value = st.channel;
	renderRemote(s);
	$("welcome").hidden = !s.firstRun;
	$("welcomeOpen").checked = st.openOnStart;
	$("dataHint").textContent = `${s.portable ? "Portable mode: everything is kept in" : "Settings, logs and wallpapers are kept in"} ${s.dataDir}. Resetting keeps a backup of your current settings.`;
	loadBackups();
}

const REMOTE_TEXT = {
	off: "Reach this Shirasaya from your phone or another computer on any network, through a free Cloudflare tunnel. The first time, the launcher downloads cloudflared (about 56 MB) from Cloudflare and checks its SHA-256.",
	downloading: "Downloading and verifying cloudflared…",
	starting: "Opening the tunnel…",
	stopping: "Turning off remote access…",
};
function renderRemote(s) {
	const r = s.remote || { state: "off" };
	const on = r.state === "online";
	const busy = r.state === "downloading" || r.state === "starting" || r.state === "stopping";
	const t = $("remoteToggle");
	t.textContent = on || busy ? "Turn off remote access" : "Turn on remote access";
	t.disabled = r.state === "stopping" || (!on && !busy && s.state !== "running");
	const text = $("remoteText");
	text.classList.toggle("err", r.state === "error");
	text.hidden = on;
	text.textContent = r.state === "error" ? r.error : s.state !== "running" && !busy ? `${REMOTE_TEXT.off} Start the server first.` : REMOTE_TEXT[r.state] || REMOTE_TEXT.off;
	$("remoteOn").hidden = !on;
	if (on) $("remoteUrl").textContent = r.url;
	$("pairText").hidden = $("pairRow").hidden = !!r.public;
	$("publicText").hidden = !r.public;
	$("remotePublic").value = String(!!s.settings.remotePublic);
	const own = s.settings.ownDomain || addrOwn;
	$("addrMode").value = own ? "own" : "quick";
	$("ownBox").hidden = !own;
	if (document.activeElement !== $("ownDomain")) $("ownDomain").value = (s.settings.ownDomain || "").replace(/^https:\/\//, "");
	$("svcUrl").textContent = `http://localhost:${s.port || s.settings.port}`;
	if (!tokenMsg) $("tokenNote").textContent = r.hasToken ? "A token is saved on this computer. It's never shown again or included in settings backups." : "No token saved yet.";
	$("remotePublic").disabled = $("addrMode").disabled = busy || on;
}
let addrOwn = false;
let tokenMsg = "";
$("remotePublic").onchange = async () => {
	if ($("remotePublic").value === "true" && !confirm("Make remote access public?\n\nAnyone who finds the address can use Shirasaya through your PC and internet connection, and websites will see your home IP address for what they do. You can switch back at any time.")) return ($("remotePublic").value = "false");
	await saveSetting({ remotePublic: $("remotePublic").value === "true" });
};
$("addrMode").onchange = () => {
	addrOwn = $("addrMode").value === "own";
	if (!addrOwn) saveSetting({ ownDomain: "" });
	renderState(snap);
};
$("ownDomain").onchange = () => saveSetting({ ownDomain: $("ownDomain").value.trim() });
$("tunnelToken").onchange = async () => {
	const r = await api.setTunnelToken($("tunnelToken").value);
	$("tunnelToken").value = "";
	tokenMsg = r.ok ? "" : r.error;
	if (!r.ok) $("tokenNote").textContent = r.error;
	renderState(await api.snapshot());
};
$("copyRemote").onclick = async () => (await api.copy(snap.remote.url), flash($("copyRemote"), "Copied"));
$("remoteToggle").onclick = () => {
	const r = snap?.remote?.state;
	return r === "online" || r === "starting" || r === "downloading" ? api.remoteOff() : api.remoteOn();
};
$("copyPair").onclick = async () => (await api.copyPairLink()) && flash($("copyPair"), "Copied");
$("unpair").onclick = async () => {
	const b = $("unpair");
	if (b.dataset.armed !== "1") {
		b.dataset.armed = "1";
		b.textContent = "Click again: every device must pair again";
		setTimeout(() => ((b.dataset.armed = ""), (b.textContent = "Unpair all devices")), 4000);
		return;
	}
	b.dataset.armed = "";
	b.textContent = "Unpair all devices";
	await api.unpairAll();
};

async function loadBackups() {
	const b = await api.listBackups();
	const sel = $("backups");
	sel.replaceChildren(...(b.length ? b.map((x) => new Option(new Date(x.at).toLocaleString(), x.file)) : [new Option("No backups yet", "")]));
	$("restoreBackup").disabled = !b.length;
}

function renderStats(x) {
	if (!snap || snap.state !== "running") return;
	$("mHealth").textContent = x.healthy ? "Healthy" : "Not responding";
	if (x.error) return;
	$("mUptime").textContent = fmtUptime(x.uptime);
	$("mCpu").textContent = x.cpuPct == null ? "…" : `${x.cpuPct.toFixed(1)}%`;
	$("mMem").textContent = fmtMB(x.memory.rss);
	$("mConn").textContent = `${x.connections.active}`;
	if (x.cpuPct != null) plot("gCpu", x.cpuPct);
	plot("gMem", x.memory.rss);
	plot("gConn", x.connections.active);
}

const logEl = $("log");
const RANK = { info: 0, warn: 1, error: 2 };
function addLog(e) {
	const lvl = $("logLevel").value;
	if (lvl !== "all" && (RANK[e.level] ?? 0) < RANK[lvl]) return;
	const q = $("logSearch").value.trim().toLowerCase();
	if (q && !e.line.toLowerCase().includes(q)) return;
	const atBottom = logEl.scrollTop + logEl.clientHeight >= logEl.scrollHeight - 8;
	const line = document.createElement("div");
	if (e.level === "error") line.className = "e";
	else if (e.level === "warn") line.className = "w";
	const text = `${new Date(e.t).toLocaleTimeString()}  ${e.line}`;
	if (q) {
		// Highlight matches with text nodes only; log lines are never parsed as HTML.
		const lower = text.toLowerCase();
		let i = 0;
		for (let j = lower.indexOf(q); j !== -1; j = lower.indexOf(q, i)) {
			line.append(text.slice(i, j));
			const m = document.createElement("mark");
			m.textContent = text.slice(j, j + q.length);
			line.append(m);
			i = j + q.length;
		}
		line.append(text.slice(i));
	} else line.textContent = text;
	logEl.append(line);
	while (logEl.childElementCount > 1500) logEl.firstChild.remove();
	if (atBottom) logEl.scrollTop = logEl.scrollHeight;
}
async function reloadLogs() {
	logEl.replaceChildren();
	(await api.logs()).forEach(addLog);
}

$("open").onclick = () => api.open();
$("toggle").onclick = () => (snap && (snap.state === "running" || snap.state === "starting") ? api.stop() : api.start());
$("restart").onclick = () => api.restart();
$("openLogs").onclick = () => api.openLogs();
$("openWallpapers").onclick = () => api.openWallpapers();
$("logLevel").onchange = reloadLogs;
let searchT = 0;
$("logSearch").oninput = () => (clearTimeout(searchT), (searchT = setTimeout(reloadLogs, 150)));
const flash = (b, text) => {
	const old = b.textContent;
	b.textContent = text;
	setTimeout(() => (b.textContent = old), 1400);
};
$("copyLogs").onclick = async () => (await api.copyLogs(), flash($("copyLogs"), "Copied"));
$("copyToken").onclick = async () => (await api.copyToken(), flash($("copyToken"), "Copied"));
$("saveProfile").onclick = async () => {
	if (await api.saveProfile($("profileName").value)) $("profileName").value = "";
};
$("profile").onchange = () => $("profile").value && api.applyProfile($("profile").value);
$("restoreBackup").onclick = async () => {
	const f = $("backups").value;
	if (!f) return;
	const r = await api.restoreBackup(f);
	const note = $("settingsNote");
	note.hidden = false;
	note.textContent = r.ok ? (r.needsRestart ? "Backup restored. Restart the server to apply it." : "Backup restored.") : "That backup couldn't be read.";
};

async function saveSetting(patch) {
	const r = await api.setSettings(patch);
	const note = $("settingsNote");
	note.hidden = !r.needsRestart;
	note.textContent = "Restart the server to apply the new port or network setting.";
}
$("port").onchange = () => {
	const p = Number($("port").value);
	if (Number.isInteger(p) && p >= 1024 && p <= 65535) saveSetting({ port: p });
	else $("port").value = snap.settings.port;
};
for (const k of ["lan", "autoStart", "openOnStart", "closeToTray", "checkUpdates", "autoRestart"]) $(k).onchange = () => saveSetting({ [k]: $(k).checked });

$("channel").onchange = () => saveSetting({ channel: $("channel").value }).then(checkUpdate);
$("welcomeOpen").onchange = () => saveSetting({ openOnStart: $("welcomeOpen").checked });
$("welcomeDone").onclick = () => api.dismissWelcome();
$("openData").onclick = () => api.openData();
$("changelog").onclick = () => api.openUrl("https://github.com/sorrowcom/Equinox-Event-Horizon/blob/main/CHANGELOG.md");
$("resetSettings").onclick = async () => {
	const b = $("resetSettings");
	if (b.dataset.armed !== "1") {
		b.dataset.armed = "1";
		b.textContent = "Click again to reset";
		setTimeout(() => ((b.dataset.armed = ""), (b.textContent = "Reset settings to defaults")), 4000);
		return;
	}
	b.dataset.armed = "";
	b.textContent = "Reset settings to defaults";
	const r = await api.resetSettings();
	const note = $("settingsNote");
	note.hidden = false;
	note.textContent = r.needsRestart ? "Settings reset. Restart the server to apply the default port and network setting." : "Settings reset. Your previous settings are in Settings backups.";
	loadBackups();
};

async function checkUpdate() {
	const r = await api.checkUpdate();
	const el = $("update");
	el.hidden = !r.ok || !r.newer;
	if (el.hidden) return;
	el.textContent = `${r.prerelease ? "Experimental version" : "Version"} ${r.latest} is available.`;
	const b = document.createElement("button");
	b.className = "ghost";
	b.textContent = "View release";
	b.onclick = () => api.openUrl(r.url);
	const dl = document.createElement("button");
	dl.className = "ghost";
	dl.textContent = "Download and verify";
	dl.onclick = async () => {
		dl.disabled = true;
		dl.textContent = "Downloading…";
		const res = await api.downloadUpdate();
		dl.textContent = res.ok ? "Verified. Shown in folder" : "Download failed";
		if (!res.ok) {
			const p = document.createElement("span");
			p.className = "hint";
			p.textContent = ` ${res.error}`;
			el.append(p);
			dl.disabled = false;
		}
	};
	el.append(b, dl);
}

api.onState(renderState);
api.onStats(renderStats);
api.onLog(addLog);
api.snapshot().then((s) => {
	renderState(s);
	if (s.settings.checkUpdates) checkUpdate();
});
reloadLogs();

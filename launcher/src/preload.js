// Narrow bridge between the sandboxed UI and the main process.
const { contextBridge, ipcRenderer } = require("electron");

const on = (ch) => (cb) => {
	const h = (_e, d) => cb(d);
	ipcRenderer.on(ch, h);
	return () => ipcRenderer.removeListener(ch, h);
};

contextBridge.exposeInMainWorld("launcher", {
	snapshot: () => ipcRenderer.invoke("snapshot"),
	logs: () => ipcRenderer.invoke("logs"),
	start: () => ipcRenderer.invoke("start"),
	stop: () => ipcRenderer.invoke("stop"),
	restart: () => ipcRenderer.invoke("restart"),
	open: () => ipcRenderer.invoke("open"),
	copy: (t) => ipcRenderer.invoke("copy", t),
	openLogs: () => ipcRenderer.invoke("openLogs"),
	openWallpapers: () => ipcRenderer.invoke("openWallpapers"),
	openUrl: (u) => ipcRenderer.invoke("openUrl", u),
	checkUpdate: () => ipcRenderer.invoke("checkUpdate"),
	setSettings: (p) => ipcRenderer.invoke("setSettings", p),
	downloadUpdate: () => ipcRenderer.invoke("downloadUpdate"),
	copyToken: () => ipcRenderer.invoke("copyToken"),
	copyLogs: () => ipcRenderer.invoke("copyLogs"),
	listBackups: () => ipcRenderer.invoke("listBackups"),
	restoreBackup: (f) => ipcRenderer.invoke("restoreBackup", f),
	saveProfile: (n) => ipcRenderer.invoke("saveProfile", n),
	deleteProfile: (n) => ipcRenderer.invoke("deleteProfile", n),
	applyProfile: (n) => ipcRenderer.invoke("applyProfile", n),
	dismissWelcome: () => ipcRenderer.invoke("dismissWelcome"),
	resetSettings: () => ipcRenderer.invoke("resetSettings"),
	openData: () => ipcRenderer.invoke("openData"),
	remoteOn: () => ipcRenderer.invoke("remoteOn"),
	remoteOff: () => ipcRenderer.invoke("remoteOff"),
	copyPairLink: () => ipcRenderer.invoke("copyPairLink"),
	unpairAll: () => ipcRenderer.invoke("unpairAll"),
	setTunnelToken: (t) => ipcRenderer.invoke("setTunnelToken", t),
	onState: on("state"),
	onStats: on("stats"),
	onLog: on("log"),
});

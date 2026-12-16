// Download manager state. The service worker (web/public/sw.js) spots page navigations that answer
// with a file, hands the file to the browser's downloader with a clean name, and reports progress
// on the "equinox:downloads" channel. This module keeps the list and sends cancel requests back.
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { useStore } from "../state/store";
import { getFrame } from "../browser/frames";
import { toast } from "../components/ui/toast";

export type DownloadStatus = "active" | "done" | "failed" | "cancelled" | "interrupted";
export type Download = {
	id: string;
	name: string;
	url: string;
	mime: string;
	size: number;
	received: number;
	status: DownloadStatus;
	startedAt: number;
	endedAt?: number;
	/** Bytes per second, smoothed. */
	speed: number;
	error?: string;
};

type Msg = { id: string; type: "start" | "progress" | "done" | "failed" | "cancelled"; name?: string; url?: string; size?: number; mime?: string; received?: number; error?: string; at?: number };

type DlState = {
	list: Download[];
	/** Tabs left blank because they navigated straight to a file, mapped to that download. */
	byTab: Record<string, string>;
	clearFinished: () => void;
	remove: (id: string) => void;
};

export const useDownloads = create<DlState>()(
	persist(
		(set) => ({
			list: [],
			byTab: {},
			clearFinished: () => set((s) => ({ list: s.list.filter((d) => d.status === "active") })),
			remove: (id) => set((s) => ({ list: s.list.filter((d) => d.id !== id) })),
		}),
		{
			name: "equinox:downloads",
			version: 1,
			partialize: (s) => ({ list: s.list.slice(0, 100) }),
			// A download that was running when the page closed can't be resumed or followed any more.
			merge: (p, current) => ({ ...current, list: ((p as Partial<DlState>)?.list || []).map((d) => (d.status === "active" ? { ...d, status: "interrupted" as const } : d)) }),
		},
	),
);

let channel: BroadcastChannel | null = null;
const lastTick = new Map<string, { t: number; b: number }>();

function patch(id: string, p: Partial<Download>) {
	useDownloads.setState((s) => ({ list: s.list.map((d) => (d.id === id ? { ...d, ...p } : d)) }));
}

/**
 * A tab that navigated straight to a file is left with a blank frame. Mark it so the tab shows the
 * download instead. The frame must stay mounted: removing it before the browser has finished saving
 * cancels the download.
 */
function claimTab(d: Download) {
	const st = useStore.getState();
	for (const t of st.tabs) {
		if (t.url !== d.url) continue;
		let blank = false;
		try {
			const href = getFrame(t.id)?.el.contentWindow?.location.href;
			blank = !href || href === "about:blank";
		} catch {}
		if (!blank) continue;
		useDownloads.setState((s) => ({ byTab: { ...s.byTab, [t.id]: d.id } }));
		st.updateTab(t.id, { loading: false, title: d.name });
	}
}

function onMessage(m: Msg) {
	const now = Date.now();
	if (m.type === "start") {
		const d: Download = { id: m.id, name: m.name || "download", url: m.url || "", mime: m.mime || "", size: m.size || 0, received: 0, status: "active", startedAt: m.at || now, speed: 0 };
		useDownloads.setState((s) => ({ list: [d, ...s.list.filter((x) => x.id !== d.id)].slice(0, 100) }));
		lastTick.set(m.id, { t: now, b: 0 });
		setTimeout(() => claimTab(d), 500);
		toast(`Downloading ${d.name}`, { action: { label: "Show", run: () => useStore.getState().setUI({ panel: "downloads" }) } });
		return;
	}
	const cur = useDownloads.getState().list.find((d) => d.id === m.id);
	if (!cur) return;
	const received = m.received ?? cur.received;
	if (m.type === "progress") {
		const prev = lastTick.get(m.id);
		let speed = cur.speed;
		if (prev && now > prev.t) {
			const inst = ((received - prev.b) * 1000) / (now - prev.t);
			speed = cur.speed ? cur.speed * 0.7 + inst * 0.3 : inst;
		}
		lastTick.set(m.id, { t: now, b: received });
		patch(m.id, { received, speed });
		return;
	}
	lastTick.delete(m.id);
	if (m.type === "done") {
		patch(m.id, { received, size: cur.size || received, status: "done", endedAt: now, speed: 0 });
		toast(`Downloaded ${cur.name}`, { kind: "success" });
	} else if (m.type === "failed") {
		patch(m.id, { received, status: "failed", endedAt: now, speed: 0, error: m.error });
		toast(`${cur.name} didn't finish downloading. Retry it from Downloads.`, { kind: "error", action: { label: "Show", run: () => useStore.getState().setUI({ panel: "downloads" }) } });
	} else if (m.type === "cancelled" && cur.status === "active") {
		patch(m.id, { received, status: "cancelled", endedAt: now, speed: 0 });
	}
}

export function installDownloads() {
	if (channel || typeof BroadcastChannel === "undefined") return;
	channel = new BroadcastChannel("equinox:downloads");
	channel.onmessage = (e) => e.data && typeof e.data.id === "string" && onMessage(e.data as Msg);
}

export function cancelDownload(id: string) {
	channel?.postMessage({ type: "cancel", id });
	patch(id, { status: "cancelled", endedAt: Date.now(), speed: 0 });
}

/** Starts the download again by loading its address through the proxy in a background tab, which closes once the file starts. */
export function retryDownload(d: Download) {
	if (!/^https?:\/\//.test(d.url)) return;
	useDownloads.getState().remove(d.id);
	useStore.getState().newTab(d.url, { background: true });
}

export function formatBytes(n: number) {
	if (!n) return "0 B";
	const u = ["B", "KB", "MB", "GB", "TB"];
	const i = Math.min(u.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
	return `${(n / 1024 ** i).toFixed(i === 0 ? 0 : n / 1024 ** i >= 100 ? 0 : 1)} ${u[i]}`;
}

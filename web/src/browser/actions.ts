// Browser commands, shared by keyboard shortcuts, menus and the command palette.
import { activeTab, useStore } from "../state/store";
import { HOME, internalPage, resolveInput, searchUrl, type SearchEngineId } from "../lib/url";
import { applyZoom, getFrame, mainVideo, setMuted, stopLoading } from "./frames";
import { hostOf } from "../lib/url";
import { toast } from "../components/ui/toast";
import { canScreenshot, captureElement } from "../lib/screenshot";
import { downloadFile } from "../lib/io";
import { useWidgets } from "../home/widgetState";

const S = () => useStore.getState();

export function openUrl(input: string, opts: { newTab?: boolean; private?: boolean } = {}) {
	const s = S();
	const url = resolveInput(input, s.settings.searchEngine);
	const searched = url !== input.trim() && !/^https?:\/\//i.test(input.trim()) && !internalPage(input) && url === searchUrl(input.trim(), s.settings.searchEngine);
	if (searched) s.addSearch(input.trim());
	const query = searched ? { q: input.trim(), engine: s.settings.searchEngine } : undefined;
	const page = internalPage(url);
	if (page && page !== "home") {
		s.setUI({ panel: page as never });
		return;
	}
	if (opts.newTab || opts.private) {
		const id = s.newTab(url, { private: opts.private });
		if (query) s.updateTab(id, { query });
		return;
	}
	s.navigate(s.activeId, url);
	if (query) s.updateTab(s.activeId, { query });
}

/** Runs the tab's last search again with another engine. */
export function searchWith(tabId: string, engine: SearchEngineId) {
	const t = S().tabs.find((x) => x.id === tabId);
	if (!t?.query) return;
	const q = t.query.q;
	S().navigate(tabId, searchUrl(q, engine));
	S().updateTab(tabId, { query: { q, engine } });
}

export function goBack() {
	getFrame(S().activeId)?.frame.back();
}
export function goForward() {
	getFrame(S().activeId)?.frame.forward();
}
export function reload() {
	const t = activeTab();
	const f = getFrame(t.id);
	if (f) {
		S().updateTab(t.id, { loading: true, error: undefined });
		f.frame.reload();
	} else if (t.url !== HOME) S().navigate(t.id, t.url);
}
export function stop() {
	const id = S().activeId;
	stopLoading(id);
	S().updateTab(id, { loading: false });
}
export function goHome() {
	S().navigate(S().activeId, HOME);
}

export function toggleMute(id = S().activeId) {
	const t = S().tabs.find((x) => x.id === id);
	if (!t) return;
	setMuted(id, !t.muted);
	S().updateTab(id, { muted: !t.muted });
}

export async function copyUrl(id = S().activeId) {
	const t = S().tabs.find((x) => x.id === id);
	if (!t || t.url === HOME) return;
	try {
		await navigator.clipboard.writeText(t.url);
		toast("Link copied", { kind: "success" });
	} catch {
		toast("Couldn't copy: clipboard access was blocked", { kind: "error" });
	}
}

/** Opens the real site directly in the browser, outside the proxy. */
export function openExternally(id = S().activeId) {
	const t = S().tabs.find((x) => x.id === id);
	if (t && /^https?:/.test(t.url)) window.open(t.url, "_blank", "noopener,noreferrer");
}

export function bookmarkActive() {
	const t = activeTab();
	if (!/^https?:/.test(t.url)) return;
	const s = S();
	const existing = s.bookmarks.find((b) => b.url === t.url);
	if (existing) {
		s.removeBookmark(existing.id);
		toast("Bookmark removed");
	} else {
		s.addBookmark({ url: t.url, title: t.title });
		toast("Bookmarked", { kind: "success", action: { label: "Undo", run: () => S().removeBookmark(S().bookmarks.find((b) => b.url === t.url)!.id) } });
	}
}

export async function toggleFullscreen() {
	try {
		if (document.fullscreenElement) await document.exitFullscreen();
		else await document.documentElement.requestFullscreen();
	} catch {
		// iOS Safari has no element fullscreen; fall back to hiding the chrome.
		S().setUI({ toolbarHidden: !S().toolbarHidden });
	}
}

export function cycleTab(dir: 1 | -1) {
	const { tabs: all, activeId, activate, activeWorkspace } = S();
	const tabs = all.filter((t) => t.workspaceId === activeWorkspace);
	const i = tabs.findIndex((t) => t.id === activeId);
	activate(tabs[(i + dir + tabs.length) % tabs.length].id);
}

export function cycleWorkspace(dir: 1 | -1) {
	const { workspaces, activeWorkspace, switchWorkspace } = S();
	if (workspaces.length < 2) return;
	const i = workspaces.findIndex((w) => w.id === activeWorkspace);
	switchWorkspace(workspaces[(i + dir + workspaces.length) % workspaces.length].id);
}

/** Page zoom for the active site, remembered per host. Returns false on the home page (not handled). */
export function pageZoom(delta: number | null): boolean {
	const t = activeTab();
	if (t.url === HOME) return false;
	const host = hostOf(t.url);
	const cur = S().siteZoom[host] || 1;
	const steps = [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];
	let next = 1;
	if (delta !== null) {
		const i = steps.findIndex((z) => z >= cur - 0.001);
		next = steps[Math.max(0, Math.min(steps.length - 1, (i < 0 ? steps.length - 1 : i) + delta))];
	}
	S().setSiteZoom(host, next);
	for (const tab of S().tabs) if (tab.url !== HOME && hostOf(tab.url) === host) applyZoom(tab.id, next);
	toast(`${host} zoom ${Math.round(next * 100)}%`);
	return true;
}

export async function pictureInPicture(id = S().activeId) {
	if (!document.pictureInPictureEnabled) return toast("This browser doesn't support picture-in-picture", { kind: "error" });
	try {
		if (document.pictureInPictureElement) return void (await document.exitPictureInPicture());
		const v = mainVideo(id);
		if (!v) return toast("There's no video on this page to pop out");
		await v.requestPictureInPicture();
	} catch (e) {
		toast(`Picture-in-picture was refused: ${(e as Error).message}`, { kind: "error" });
	}
}

export async function screenshot(id = S().activeId) {
	const t = S().tabs.find((x) => x.id === id);
	const el = getFrame(id)?.el;
	if (!t || t.url === HOME || !el) return toast("Open a site first, then take a screenshot");
	const unsupported = "This browser can't capture tabs, so screenshots aren't available here. Use your device's own screenshot instead.";
	if (!canScreenshot()) return toast(unsupported, { kind: "error" });
	try {
		const { blob, cropped } = await captureElement(el);
		const name = `${(hostOf(t.url) || "page").replace(/[^a-z0-9.-]+/gi, "-")}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.png`;
		downloadFile(name, blob, "image/png");
		toast(cropped ? `Saved ${name}` : `Saved ${name}. You shared a window or screen rather than this tab, so the whole capture was saved.`, { kind: "success", ttl: cropped ? undefined : 8000 });
	} catch (e) {
		const err = e as Error;
		if (err.name === "NotSupportedError") return toast(unsupported, { kind: "error" });
		toast(err.name === "NotAllowedError" ? "Screenshot cancelled. Allow sharing this tab when the browser asks to take one." : `Couldn't take the screenshot. ${err.message}`, { kind: err.name === "NotAllowedError" ? "info" : "error" });
	}
}

export function toggleSplit() {
	const s = S();
	if (s.split) return s.setSplit(null);
	const active = activeTab();
	if (active.url === HOME) return toast("Open a site first, then split the view");
	const others = s.tabs.filter((t) => t.workspaceId === s.activeWorkspace && t.id !== active.id && t.url !== HOME);
	const partner = others.sort((a, b) => b.lastActive - a.lastActive)[0];
	if (partner) return s.setSplit({ a: active.id, b: partner.id, ratio: 0.5 });
	// No second site yet: open a new tab beside this one and focus its address bar.
	const id = s.newTab(HOME, { after: active.id });
	s.setSplit({ a: active.id, b: id, ratio: 0.5 });
}

export function zoom(delta: number | null) {
	const s = S();
	const v = delta === null ? 1 : Math.min(1.3, Math.max(0.8, Math.round((s.settings.uiScale + delta) * 100) / 100));
	s.setSettings({ uiScale: v });
	toast(`Interface zoom ${Math.round(v * 100)}%`);
}

export const ACTIONS: Record<string, { label: string; run: () => unknown }> = {
	newTab: { label: "New tab", run: () => S().newTab() },
	privateTab: { label: "New private tab", run: () => S().newTab(HOME, { private: true }) },
	closeTab: { label: "Close tab", run: () => S().closeTab(S().activeId) },
	reopenTab: { label: "Reopen closed tab", run: () => S().reopenClosed() },
	nextTab: { label: "Next tab", run: () => cycleTab(1) },
	prevTab: { label: "Previous tab", run: () => cycleTab(-1) },
	focusAddress: { label: "Focus address bar", run: () => S().focusAddress() },
	reload: { label: "Reload page", run: reload },
	home: { label: "Go home", run: goHome },
	palette: { label: "Command palette", run: () => S().setUI({ paletteOpen: !S().paletteOpen }) },
	ai: { label: "Shirasaya AI", run: () => S().setUI({ panel: S().panel === "ai" ? null : "ai" }) },
	settings: { label: "Open settings", run: () => S().setUI({ panel: "settings" }) },
	history: { label: "Open history", run: () => S().setUI({ panel: "history" }) },
	bookmarks: { label: "Open bookmarks", run: () => S().setUI({ panel: "bookmarks" }) },
	bookmarkPage: { label: "Bookmark this page", run: bookmarkActive },
	find: { label: "Find in page", run: () => S().setUI({ findOpen: true }) },
	fullscreen: { label: "Toggle fullscreen", run: toggleFullscreen },
	toggleToolbar: { label: "Hide or show toolbar", run: () => S().setUI({ toolbarHidden: !S().toolbarHidden }) },
	toggleVerticalTabs: { label: "Toggle vertical tabs", run: () => S().setSettings({ verticalTabs: !S().settings.verticalTabs }) },
	duplicateTab: { label: "Duplicate tab", run: () => S().duplicateTab(S().activeId) },
	zoomIn: { label: "Zoom interface in", run: () => zoom(0.05) },
	zoomOut: { label: "Zoom interface out", run: () => zoom(-0.05) },
	zoomReset: { label: "Reset interface zoom", run: () => zoom(null) },
	pageZoomIn: { label: "Zoom page in", run: () => pageZoom(1) },
	pageZoomOut: { label: "Zoom page out", run: () => pageZoom(-1) },
	pageZoomReset: { label: "Reset page zoom", run: () => pageZoom(null) },
	splitView: { label: "Split view", run: toggleSplit },
	pip: { label: "Picture-in-picture", run: () => void pictureInPicture() },
	reader: { label: "Reading mode", run: () => S().setUI({ reader: !S().reader }) },
	screenshot: { label: "Take a screenshot of the page", run: () => void screenshot() },
	nextWorkspace: { label: "Next workspace", run: () => cycleWorkspace(1) },
	prevWorkspace: { label: "Previous workspace", run: () => cycleWorkspace(-1) },
	compactMode: { label: "Toggle compact mode", run: () => S().setSettings({ compactMode: !S().settings.compactMode }) },
	themes: { label: "Open the Workshop: themes", run: () => S().setUI({ panel: "themes" }) },
	wallpapers: { label: "Open the Workshop: wallpapers", run: () => S().setUI({ panel: "wallpapers" }) },
	tools: { label: "Open tools: calculator, converter, translator", run: () => S().setUI({ panel: S().panel === "tools" ? null : "tools" }) },
	widgets: { label: "Show or hide home widgets", run: () => useWidgets.getState().set({ open: !useWidgets.getState().open }) },
	privacy: { label: "Open Privacy and Security Center", run: () => S().setUI({ panel: "privacy" }) },
};

/* ---------- keyboard ---------- */
export function comboOf(e: KeyboardEvent): string {
	const k = e.key.toLowerCase();
	const named: Record<string, string> = { ",": "comma", "=": "equal", "+": "equal", "-": "minus", " ": "space" };
	// With Alt held, macOS reports special characters in e.key, so prefer the physical key.
	const code = e.code.startsWith("Key") ? e.code.slice(3).toLowerCase() : e.code.startsWith("Digit") ? e.code.slice(5) : null;
	const key = named[k] || (e.altKey && code ? code : k);
	const parts = [];
	if (e.ctrlKey || e.metaKey) parts.push("mod");
	if (e.altKey) parts.push("alt");
	if (e.shiftKey) parts.push("shift");
	parts.push(key);
	return parts.join("+");
}

export function handleKey(e: KeyboardEvent): boolean {
	if (["Control", "Alt", "Shift", "Meta"].includes(e.key)) return false;
	const combo = comboOf(e);
	const binds = S().settings.keybinds;
	for (const [action, c] of Object.entries(binds)) {
		if (c === combo && ACTIONS[action]) {
			// An action that returns false didn't apply here (page zoom on the home page), so the
			// browser keeps its default behaviour for the key.
			if (ACTIONS[action].run() === false) return false;
			e.preventDefault();
			e.stopPropagation();
			return true;
		}
	}
	return false;
}

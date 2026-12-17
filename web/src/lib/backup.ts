// Automatic settings backups: once a day, the last 5 copies of settings, shortcuts and bookmarks,
// kept in this browser's localStorage. Nothing leaves the device.
import { DEFAULT_SETTINGS, useStore, type Settings } from "../state/store";
import { ACTIVE_PROFILE } from "./profiles";

// Main keeps the original prefix; other profiles get their own (see lib/profiles.ts).
const PREFIX = ACTIVE_PROFILE === "main" ? "equinox:backup:" : `equinox:backup@${ACTIVE_PROFILE}:`;
const KEEP = 5;

export function listBackups(): { key: string; at: number }[] {
	return Object.keys(localStorage)
		.filter((k) => k.startsWith(PREFIX))
		.map((k) => ({ key: k, at: Number(k.slice(PREFIX.length)) || 0 }))
		.sort((a, b) => b.at - a.at);
}

export function backupNow() {
	const { settings, shortcuts, bookmarks } = useStore.getState();
	try {
		localStorage.setItem(PREFIX + Date.now(), JSON.stringify({ settings, shortcuts, bookmarks }));
	} catch {
		return; // Storage full: skip rather than evict the live state.
	}
	for (const b of listBackups().slice(KEEP)) localStorage.removeItem(b.key);
}

export function maybeBackup() {
	if (!useStore.getState().settings.autoBackup) return;
	const last = listBackups()[0]?.at || 0;
	if (Date.now() - last > 86_400_000) backupNow();
}

export function restoreBackup(key: string) {
	const raw = localStorage.getItem(key);
	if (!raw) return;
	const d = JSON.parse(raw) as { settings?: Partial<Settings>; shortcuts?: unknown[]; bookmarks?: unknown[] };
	const s = useStore.getState();
	const clean = Object.fromEntries(Object.entries(d.settings || {}).filter(([k]) => k in DEFAULT_SETTINGS)) as Partial<Settings>;
	s.setSettings(clean);
	const okUrl = (x: unknown) => !!x && typeof (x as { url?: unknown }).url === "string" && /^https?:/.test((x as { url: string }).url);
	if (Array.isArray(d.shortcuts)) s.setShortcuts(d.shortcuts.filter(okUrl) as never);
	if (Array.isArray(d.bookmarks)) s.setBookmarks(d.bookmarks.filter(okUrl) as never);
}

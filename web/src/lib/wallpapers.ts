// Wallpapers: the server's folder (GET /api/wallpapers) plus files the user adds, kept in this
// browser's IndexedDB so large videos never go through localStorage or the server.
import { create } from "zustand";

export type Wallpaper = {
	id: string;
	name: string;
	url: string;
	kind: "video" | "image";
	custom?: boolean;
	/** Video encodings, best first; the browser plays the first it supports. */
	sources?: { url: string; type: string }[];
	/** A still of the video: shown while it loads, when motion is off, and if the video can't play. */
	poster?: string;
};

const DB = "equinox-wallpapers";
const STORE = "files";
const open = () =>
	new Promise<IDBDatabase>((res, rej) => {
		const r = indexedDB.open(DB, 1);
		r.onupgradeneeded = () => r.result.createObjectStore(STORE);
		r.onsuccess = () => res(r.result);
		r.onerror = () => rej(r.error);
	});
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
	const db = await open();
	return new Promise<T>((res, rej) => {
		const q = fn(db.transaction(STORE, mode).objectStore(STORE));
		q.onsuccess = () => res(q.result);
		q.onerror = () => rej(q.error);
	});
}

type Stored = { name: string; type: string; blob: Blob };
const urls = new Map<string, string>(); // object URLs, made once per file

export const MAX_WALLPAPER_BYTES = 400 * 1024 * 1024;

export const useWallpapers = create<{ list: Wallpaper[]; loaded: boolean; load: () => Promise<void>; add: (f: File) => Promise<string>; remove: (id: string) => Promise<void> }>()((set, get) => ({
	list: [],
	loaded: false,
	async load() {
		const server: Wallpaper[] = await fetch("/api/wallpapers")
			.then((r) => (r.ok ? r.json() : []))
			.catch(() => []);
		let custom: Wallpaper[] = [];
		try {
			const keys = (await tx("readonly", (s) => s.getAllKeys())) as string[];
			for (const k of keys) {
				const v = (await tx("readonly", (s) => s.get(k))) as Stored | undefined;
				if (!v) continue;
				if (!urls.has(k)) urls.set(k, URL.createObjectURL(v.blob));
				custom.push({ id: `custom:${k}`, name: v.name, url: urls.get(k)!, kind: v.type.startsWith("video/") ? "video" : "image", custom: true });
			}
		} catch {
			custom = []; // IndexedDB unavailable (some private windows): server wallpapers still work
		}
		set({ list: [...server, ...custom], loaded: true });
	},
	async add(f) {
		if (!/^(video|image)\//.test(f.type)) throw new Error("Choose a video or image file (MP4, WebM, JPG, PNG, WebP or GIF).");
		if (f.size > MAX_WALLPAPER_BYTES) throw new Error("That file is over 400 MB. Choose a smaller one or compress it first.");
		const key = crypto.randomUUID();
		await tx("readwrite", (s) => s.put({ name: f.name.replace(/\.[^.]+$/, "").slice(0, 60), type: f.type, blob: f } satisfies Stored, key));
		await get().load();
		return `custom:${key}`;
	},
	async remove(id) {
		const k = id.replace(/^custom:/, "");
		await tx("readwrite", (s) => s.delete(k));
		const u = urls.get(k);
		if (u) URL.revokeObjectURL(u);
		urls.delete(k);
		await get().load();
	},
}));

// Application state. Persisted to localStorage (key "equinox:v1"); private tabs are never persisted.
import { ENVIRONMENTS, isHoleEnv, type BlackHoleSettings } from "../scenes/environments";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { HOME, type SearchEngineId } from "../lib/url";
import { DEFAULT_QUICK, SITES } from "../lib/sites";
import { DEFAULT_PALETTE, type Palette, type ThemeDef } from "../lib/themes";
import { profileKey } from "../lib/profiles";

export const uid = () => Math.random().toString(36).slice(2, 10);

export type Tab = {
	id: string;
	url: string;
	title: string;
	favicon?: string;
	loading: boolean;
	pinned: boolean;
	private: boolean;
	muted: boolean;
	groupId?: string;
	lastActive: number;
	suspended?: boolean;
	error?: string;
	/** Incremented to ask the view to navigate to `url` (e.g. typed in the address bar). */
	navSeq: number;
	/** The search that started this tab's current page, so a blocked search can be offered elsewhere. */
	query?: { q: string; engine: SearchEngineId };
	workspaceId: string;
};
export type Workspace = { id: string; name: string; icon: string; color: string; isolated: boolean; lastActiveId?: string };
export type Snapshot = { id: string; name: string; createdAt: number; tabs: { url: string; title: string }[] };
export type SceneId = "eventhorizon" | "singularity" | "void" | "accretion" | "celestial" | "horizon" | "orbit" | "minimal" | "custom" | "image";
/** posX/posY and zoom frame the wallpaper (a crop that never changes the file); trimStart/trimEnd (seconds, 0 = whole video) set the part of a video that loops. */
export type WallpaperSettings = { id: string; blur: number; brightness: number; posX: number; posY: number; zoom: number; fit: "cover" | "contain"; speed: number; still: boolean; trimStart: number; trimEnd: number };
export type SoundProfile = "off" | "soft" | "glass" | "wood";
export type SceneBase = Exclude<SceneId, "custom" | "image">;
export type TabGroup = { id: string; name: string; color: string; collapsed: boolean };
export type ClosedTab = { url: string; title: string; favicon?: string; closedAt: number };
export type HistoryEntry = { url: string; title: string; favicon?: string; visitedAt: number; visits: number };
export type Bookmark = { id: string; url: string; title: string; folder: string; createdAt: number };
export type Shortcut = { id: string; title: string; url: string; icon?: string; folder?: string; pinned: boolean; favorite: boolean };

export type TrailMode = "particles" | "comet" | "ribbon" | "glow" | "orbit" | "stardust" | "minimal" | "off";
export type GraphicsPreset = "ultra-performance" | "performance" | "balanced" | "quality" | "ultra" | "custom";
export type GlobeQuality = "low" | "medium" | "high" | "ultra";

export type Settings = {
	themeId: string;
	palette: Palette;
	light: boolean;
	accentA: string;
	accentB: string;
	scene: SceneId;
	/** Singularity Studio: the black hole as the user has tuned it. Picking an environment loads its preset here. */
	blackhole: BlackHoleSettings;
	sceneCustom: { base: SceneBase; colorA: string; colorB: string; particles: number; speed: number; glow: number; stars: number };
	backgroundImage: string;
	/** PRIMA LUX wallpaper. id: a server wallpaper ("gargantua"), "custom:<key>" (stored in this browser) or "scene" (generated scenes). */
	wallpaper: WallpaperSettings;
	font: "geist" | "mono" | "system" | "serif";
	tabStyle: "pill" | "line" | "minimal";
	toolbarStyle: "solid" | "glass";
	/** Panels, menus and bars: clear liquid glass, or solid. */
	surface: "liquid" | "solid";
	/** Corner roundness, as a multiple of the default radii (0 = square, 2 = very round). */
	corner: number;
	/** Liquid glass: how much the background is blurred (px) and how dark the glass is tinted (0 to 1). */
	glass: { blur: number; tint: number };
	/** Interface sounds on clicks and toggles, made by the browser (no audio files). */
	sounds: SoundProfile;
	soundVolume: number;
	/** Favourite wallpapers ("wp:<id>") and themes ("theme:<id>") in the Workshop. */
	favorites: string[];
	/** Lite mode for weak devices: no blur, no video, no WebGL, minimal motion. "auto" turns it on when the device looks weak. */
	lite: "auto" | "on" | "off";
	hoverEffects: "full" | "subtle" | "off";
	transitionSpeed: number;
	introStyle: "cinematic" | "short";
	compactMode: boolean;
	startupUrl: string;
	autoBackup: boolean;
	searchEngine: SearchEngineId;
	/** Backup relays the user added (wss:// URLs). Each relay must also list this site in SHIRASAYA_ALLOWED_ORIGINS. */
	relays: string[];
	searchSuggestions: boolean;
	startup: "home" | "restore" | "url";
	intro: "always" | "first" | "never";
	density: "compact" | "comfortable";
	uiScale: number;
	verticalTabs: boolean;
	showBookmarksBar: boolean;
	/** Bookmark folders, kept here so a folder you make stays even while it's empty. */
	bookmarkFolders: string[];
	tabWidth: "compact" | "regular" | "wide";
	shortcutStyle: "tiles" | "minimal";
	homeShowQuickAccess: boolean;
	homeShowRecent: boolean;
	homeShowStatus: boolean;
	trail: { mode: TrailMode; color: string; density: number; length: number; speed: number; glow: number; opacity: number; size: number; fade: number };
	graphics: { preset: GraphicsPreset; particles: number; globeQuality: GlobeQuality; dpr: number; autoAdapt: boolean };
	reducedMotion: "system" | "on" | "off";
	/** Text size, as a multiple of the default (0.85 to 1.5). Scales text only; Interface zoom scales everything. */
	textScale: number;
	/** High contrast: brighter secondary text and lines, solid surfaces, stronger focus rings. */
	contrast: "system" | "normal" | "high";
	/** Data saver: still wallpapers, no video previews, no search suggestions, weather only on request. "auto" follows the browser's Save-Data setting. */
	dataSaver: "auto" | "on" | "off";
	motionIntensity: number;
	suspendAfterMin: number; // 0 = never
	historyRetentionDays: number; // 0 = forever
	keepHistory: boolean;
	keepSearchHistory: boolean;
	openPrivateByDefault: boolean;
	confirmCloseMany: boolean;
	keybinds: Record<string, string>;
	onboarded: boolean;
	introSeen: boolean;
	lastVersion: string;
};

export const DEFAULT_KEYBINDS: Record<string, string> = {
	newTab: "alt+t",
	ai: "alt+i",
	closeTab: "alt+w",
	reopenTab: "alt+shift+t",
	privateTab: "alt+shift+p",
	nextTab: "alt+arrowright",
	prevTab: "alt+arrowleft",
	focusAddress: "alt+l",
	reload: "alt+r",
	home: "alt+h",
	palette: "mod+k",
	settings: "alt+comma",
	history: "alt+y",
	bookmarks: "alt+b",
	bookmarkPage: "alt+d",
	find: "alt+f",
	fullscreen: "alt+enter",
	toggleToolbar: "alt+shift+h",
	toggleVerticalTabs: "alt+shift+v",
	duplicateTab: "alt+shift+d",
	zoomIn: "alt+equal",
	zoomOut: "alt+minus",
	zoomReset: "alt+0",
	pageZoomIn: "mod+equal",
	pageZoomOut: "mod+minus",
	pageZoomReset: "mod+0",
	splitView: "alt+shift+s",
	pip: "alt+shift+o",
	reader: "alt+shift+r",
	nextWorkspace: "alt+shift+arrowright",
	prevWorkspace: "alt+shift+arrowleft",
	compactMode: "alt+shift+c",
	themes: "",
	privacy: "",
};

export const DEFAULT_SETTINGS: Settings = {
	themeId: "original",
	palette: DEFAULT_PALETTE,
	light: false,
	accentA: "#c9ccd4",
	accentB: "#ffffff",
	scene: "eventhorizon",
	blackhole: { ...ENVIRONMENTS.eventhorizon.s },
	sceneCustom: { base: "horizon", colorA: "#c9ccd4", colorB: "#ffffff", particles: 0.6, speed: 1, glow: 1, stars: 0.7 },
	backgroundImage: "",
	wallpaper: { id: "shirasaya", blur: 0, brightness: 1, posX: 60, posY: 50, zoom: 1, fit: "cover", speed: 1, still: false, trimStart: 0, trimEnd: 0 },
	font: "geist",
	tabStyle: "pill",
	toolbarStyle: "solid",
	surface: "liquid",
	corner: 1,
	glass: { blur: 26, tint: 0.42 },
	sounds: "off",
	soundVolume: 0.5,
	favorites: [],
	lite: "auto",
	hoverEffects: "full",
	transitionSpeed: 1,
	introStyle: "short",
	compactMode: false,
	startupUrl: "",
	autoBackup: true,
	searchEngine: "bing",
	relays: [],
	searchSuggestions: true,
	startup: "restore",
	intro: "always",
	density: "compact",
	uiScale: 1,
	verticalTabs: false,
	showBookmarksBar: true,
	bookmarkFolders: ["Bookmarks bar"],
	tabWidth: "regular",
	shortcutStyle: "tiles",
	homeShowQuickAccess: true,
	homeShowRecent: true,
	homeShowStatus: true,
	trail: { mode: "stardust", color: "#ffffff", density: 0.6, length: 0.5, speed: 0.5, glow: 0.6, opacity: 0.9, size: 0.5, fade: 0.5 },
	graphics: { preset: "balanced", particles: 0.6, globeQuality: "medium", dpr: 1.5, autoAdapt: true },
	reducedMotion: "system",
	textScale: 1,
	contrast: "system",
	dataSaver: "auto",
	motionIntensity: 1,
	suspendAfterMin: 30,
	historyRetentionDays: 90,
	keepHistory: true,
	keepSearchHistory: true,
	openPrivateByDefault: false,
	confirmCloseMany: true,
	keybinds: DEFAULT_KEYBINDS,
	onboarded: false,
	introSeen: false,
	lastVersion: "",
};

export const GRAPHICS_PRESETS: Record<Exclude<GraphicsPreset, "custom">, Settings["graphics"]> = {
	"ultra-performance": { preset: "ultra-performance", particles: 0, globeQuality: "low", dpr: 0.75, autoAdapt: true },
	performance: { preset: "performance", particles: 0.25, globeQuality: "low", dpr: 1, autoAdapt: true },
	balanced: { preset: "balanced", particles: 0.6, globeQuality: "medium", dpr: 1.5, autoAdapt: true },
	quality: { preset: "quality", particles: 1, globeQuality: "high", dpr: 2, autoAdapt: true },
	ultra: { preset: "ultra", particles: 1, globeQuality: "ultra", dpr: 2, autoAdapt: false },
};
/** Ordered lowest to highest, for automatic step-downs. */
export const PRESET_ORDER: Exclude<GraphicsPreset, "custom">[] = ["ultra-performance", "performance", "balanced", "quality", "ultra"];

export const MAIN_WS = "main";
const defaultWorkspace = (): Workspace => ({ id: MAIN_WS, name: "Personal", icon: "orbit", color: "#c9ccd4", isolated: false });

const defaultShortcuts = (): Shortcut[] =>
	DEFAULT_QUICK.map((id) => SITES.find((s) => s.id === id)!).map((s) => ({ id: s.id, title: s.name, url: s.url, icon: s.icon, pinned: true, favorite: false }));

export type Panel = null | "settings" | "history" | "bookmarks" | "directory" | "help" | "downloads" | "tabsearch" | "themes" | "wallpapers" | "privacy" | "whatsnew" | "workspaces" | "server" | "studio" | "ai" | "tools";

type State = {
	tabs: Tab[];
	groups: TabGroup[];
	activeId: string;
	closed: ClosedTab[];
	history: HistoryEntry[];
	searchHistory: string[];
	bookmarks: Bookmark[];
	shortcuts: Shortcut[];
	settings: Settings;
	workspaces: Workspace[];
	activeWorkspace: string;
	/** Split view: the active tab is shown beside `with`. */
	/** Two tabs side by side. Shown while the active tab is one of them. */
	split: { a: string; b: string; ratio: number } | null;
	snapshots: Snapshot[];
	siteZoom: Record<string, number>;
	customThemes: ThemeDef[];
	// transient UI (not persisted)
	panel: Panel;
	settingsSection: string;
	paletteOpen: boolean;
	findOpen: boolean;
	toolbarHidden: boolean;
	fullscreen: boolean;
	/** Immersive view: everything but the home wallpaper is hidden until the next click or key. */
	immersive: boolean;
	focusAddressSeq: number;
	reader: boolean;
};

type Actions = {
	newTab: (url?: string, opts?: { private?: boolean; background?: boolean; after?: string }) => string;
	closeTab: (id: string) => void;
	closeOthers: (id: string) => void;
	closeRight: (id: string) => void;
	activate: (id: string) => void;
	updateTab: (id: string, patch: Partial<Tab>) => void;
	navigate: (id: string, url: string) => void;
	reopenClosed: () => void;
	moveTab: (from: string, to: string) => void;
	reorderTabs: (ids: string[]) => void;
	duplicateTab: (id: string) => void;
	togglePin: (id: string) => void;
	groupTab: (id: string, groupId: string | null) => void;
	createGroup: (name: string, tabIds: string[]) => string;
	updateGroup: (id: string, patch: Partial<TabGroup>) => void;
	removeGroup: (id: string) => void;
	addHistory: (e: { url: string; title: string; favicon?: string }) => void;
	removeHistory: (url: string) => void;
	clearHistory: (sinceMs?: number) => void;
	addSearch: (q: string) => void;
	clearSearchHistory: () => void;
	addBookmark: (b: { url: string; title: string; folder?: string }) => void;
	removeBookmark: (id: string) => void;
	updateBookmark: (id: string, patch: Partial<Bookmark>) => void;
	setBookmarks: (b: Bookmark[]) => void;
	setShortcuts: (s: Shortcut[]) => void;
	addShortcut: (s: Omit<Shortcut, "id" | "pinned" | "favorite"> & Partial<Shortcut>) => void;
	updateShortcut: (id: string, patch: Partial<Shortcut>) => void;
	removeShortcut: (id: string) => void;
	setSettings: (patch: Partial<Settings>) => void;
	resetSettings: (keys?: (keyof Settings)[]) => void;
	setUI: (patch: Partial<Pick<State, "panel" | "settingsSection" | "paletteOpen" | "findOpen" | "toolbarHidden" | "fullscreen" | "immersive" | "reader">>) => void;
	focusAddress: () => void;
	factoryReset: () => void;
	createWorkspace: (w?: Partial<Workspace>) => string;
	updateWorkspace: (id: string, patch: Partial<Workspace>) => void;
	removeWorkspace: (id: string) => void;
	switchWorkspace: (id: string) => void;
	moveTabToWorkspace: (tabId: string, wsId: string) => void;
	setSplit: (split: State["split"]) => void;
	saveSnapshot: (name: string) => void;
	restoreSnapshot: (id: string) => void;
	removeSnapshot: (id: string) => void;
	setSiteZoom: (host: string, zoom: number) => void;
	saveTheme: (t: ThemeDef) => void;
	removeTheme: (id: string) => void;
};

const homeTab = (workspaceId = MAIN_WS): Tab => ({ id: uid(), url: HOME, title: "New tab", loading: false, pinned: false, private: false, muted: false, lastActive: Date.now(), navSeq: 0, workspaceId });
/** Tabs in one workspace. Select `tabs` and `activeWorkspace` separately, then call this (selectors must not build arrays). */
export const tabsIn = (tabs: Tab[], ws: string) => tabs.filter((t) => t.workspaceId === ws);

const firstTab = homeTab();

export const useStore = create<State & Actions>()(
	persist(
		(set, get) => ({
			tabs: [firstTab],
			groups: [],
			activeId: firstTab.id,
			closed: [],
			history: [],
			searchHistory: [],
			bookmarks: [],
			shortcuts: defaultShortcuts(),
			settings: DEFAULT_SETTINGS,
			workspaces: [defaultWorkspace()],
			activeWorkspace: MAIN_WS,
			split: null,
			snapshots: [],
			siteZoom: {},
			customThemes: [],
			panel: null,
			settingsSection: "appearance",
			paletteOpen: false,
			findOpen: false,
			toolbarHidden: false,
			fullscreen: false,
			immersive: false,
			focusAddressSeq: 0,
			reader: false,

			newTab(url = HOME, opts = {}) {
				const priv = opts.private ?? (get().settings.openPrivateByDefault && url === HOME);
				const tab: Tab = { ...homeTab(get().activeWorkspace), url, title: url === HOME ? (priv ? "Private tab" : "New tab") : url, private: !!priv, loading: url !== HOME };
				set((s) => {
					const tabs = [...s.tabs];
					const afterIdx = opts.after ? tabs.findIndex((t) => t.id === opts.after) : -1;
					if (afterIdx >= 0) tabs.splice(afterIdx + 1, 0, tab);
					else tabs.push(tab);
					return { tabs, activeId: opts.background ? s.activeId : tab.id, panel: null };
				});
				if (url === HOME && !opts.background) get().focusAddress();
				return tab.id;
			},
			closeTab(id) {
				set((s) => {
					const idx = s.tabs.findIndex((t) => t.id === id);
					if (idx < 0) return s;
					const tab = s.tabs[idx];
					const closed = tab.private || tab.url === HOME ? s.closed : [{ url: tab.url, title: tab.title, favicon: tab.favicon, closedAt: Date.now() }, ...s.closed].slice(0, 25);
					let tabs = s.tabs.filter((t) => t.id !== id);
					// A workspace never ends up empty.
					if (!tabs.some((t) => t.workspaceId === tab.workspaceId)) tabs = [...tabs, homeTab(tab.workspaceId)];
					// Closing the active tab activates its right neighbour in the same workspace, else its left one.
					const same = tabs.filter((t) => t.workspaceId === tab.workspaceId);
					const pos = s.tabs.filter((t) => t.workspaceId === tab.workspaceId).findIndex((t) => t.id === id);
					const activeId = s.activeId === id ? (same[pos] || same[pos - 1] || same[0]).id : s.activeId;
					const split = s.split && (s.split.a === id || s.split.b === id) ? null : s.split;
					return { tabs, closed, activeId, split };
				});
			},
			closeOthers(id) {
				const ws = get().tabs.find((t) => t.id === id)?.workspaceId;
				get().tabs.filter((t) => t.id !== id && !t.pinned && t.workspaceId === ws).forEach((t) => get().closeTab(t.id));
			},
			closeRight(id) {
				const ws = get().tabs.find((t) => t.id === id)?.workspaceId;
				const same = get().tabs.filter((t) => t.workspaceId === ws);
				same.slice(same.findIndex((t) => t.id === id) + 1).filter((t) => !t.pinned).forEach((t) => get().closeTab(t.id));
			},
			activate(id) {
				set((s) => {
					const t = s.tabs.find((x) => x.id === id);
					return {
						activeId: id,
						activeWorkspace: t?.workspaceId || s.activeWorkspace,
						tabs: s.tabs.map((x) => (x.id === id ? { ...x, lastActive: Date.now(), suspended: false } : x)),
					};
				});
			},
			updateTab(id, patch) {
				set((s) => ({ tabs: s.tabs.map((t) => (t.id === id ? { ...t, ...patch } : t)) }));
			},
			navigate(id, url) {
				set((s) => ({
					tabs: s.tabs.map((t) => (t.id === id ? { ...t, url, loading: url !== "equinox://home", error: undefined, query: undefined, navSeq: t.navSeq + 1, suspended: false, title: t.url === url ? t.title : url } : t)),
					panel: null,
				}));
			},
			reopenClosed() {
				const [last, ...rest] = get().closed;
				if (!last) return;
				set({ closed: rest });
				get().newTab(last.url);
			},
			moveTab(from, to) {
				set((s) => {
					const tabs = [...s.tabs];
					const a = tabs.findIndex((t) => t.id === from);
					const b = tabs.findIndex((t) => t.id === to);
					if (a < 0 || b < 0) return s;
					const [t] = tabs.splice(a, 1);
					tabs.splice(b, 0, t);
					return { tabs };
				});
			},
			reorderTabs(ids) {
				set((s) => ({ tabs: ids.map((id) => s.tabs.find((t) => t.id === id)!).filter(Boolean).concat(s.tabs.filter((t) => !ids.includes(t.id))) }));
			},
			duplicateTab(id) {
				const t = get().tabs.find((x) => x.id === id);
				if (t) get().newTab(t.url, { private: t.private, after: id });
			},
			togglePin(id) {
				set((s) => {
					const tabs = s.tabs.map((t) => (t.id === id ? { ...t, pinned: !t.pinned } : t));
					// Pinned tabs live at the front.
					return { tabs: [...tabs.filter((t) => t.pinned), ...tabs.filter((t) => !t.pinned)] };
				});
			},
			groupTab(id, groupId) {
				set((s) => ({ tabs: s.tabs.map((t) => (t.id === id ? { ...t, groupId: groupId || undefined } : t)) }));
			},
			createGroup(name, tabIds) {
				const colors = ["#aab6cc", "#eadcc2", "#9fd3b4", "#e8c98a", "#a99ae8", "#e5816f"];
				const g: TabGroup = { id: uid(), name, color: colors[get().groups.length % colors.length], collapsed: false };
				set((s) => ({ groups: [...s.groups, g], tabs: s.tabs.map((t) => (tabIds.includes(t.id) ? { ...t, groupId: g.id } : t)) }));
				return g.id;
			},
			updateGroup(id, patch) {
				set((s) => ({ groups: s.groups.map((g) => (g.id === id ? { ...g, ...patch } : g)) }));
			},
			removeGroup(id) {
				set((s) => ({ groups: s.groups.filter((g) => g.id !== id), tabs: s.tabs.map((t) => (t.groupId === id ? { ...t, groupId: undefined } : t)) }));
			},
			addHistory({ url, title, favicon }) {
				if (!get().settings.keepHistory || url.startsWith("equinox://")) return;
				set((s) => {
					const existing = s.history.find((h) => h.url === url);
					const entry: HistoryEntry = { url, title: title || existing?.title || url, favicon: favicon || existing?.favicon, visitedAt: Date.now(), visits: (existing?.visits || 0) + 1 };
					return { history: [entry, ...s.history.filter((h) => h.url !== url)].slice(0, 5000) };
				});
			},
			removeHistory(url) {
				set((s) => ({ history: s.history.filter((h) => h.url !== url) }));
			},
			clearHistory(sinceMs) {
				set((s) => ({ history: sinceMs ? s.history.filter((h) => h.visitedAt < Date.now() - sinceMs) : [], closed: sinceMs ? s.closed : [] }));
			},
			addSearch(q) {
				if (!get().settings.keepSearchHistory) return;
				set((s) => ({ searchHistory: [q, ...s.searchHistory.filter((x) => x !== q)].slice(0, 100) }));
			},
			clearSearchHistory() {
				set({ searchHistory: [] });
			},
			addBookmark({ url, title, folder = "Bookmarks bar" }) {
				if (get().bookmarks.some((b) => b.url === url)) return;
				set((s) => ({ bookmarks: [...s.bookmarks, { id: uid(), url, title, folder, createdAt: Date.now() }] }));
			},
			removeBookmark(id) {
				set((s) => ({ bookmarks: s.bookmarks.filter((b) => b.id !== id) }));
			},
			updateBookmark(id, patch) {
				set((s) => ({ bookmarks: s.bookmarks.map((b) => (b.id === id ? { ...b, ...patch } : b)) }));
			},
			setBookmarks(bookmarks) {
				set({ bookmarks });
			},
			setShortcuts(shortcuts) {
				set({ shortcuts });
			},
			addShortcut(s) {
				set((st) => ({ shortcuts: [...st.shortcuts, { pinned: true, favorite: false, ...s, id: uid() }] }));
			},
			updateShortcut(id, patch) {
				set((s) => ({ shortcuts: s.shortcuts.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));
			},
			removeShortcut(id) {
				set((s) => ({ shortcuts: s.shortcuts.filter((x) => x.id !== id) }));
			},
			setSettings(patch) {
				set((s) => ({ settings: { ...s.settings, ...patch } }));
			},
			resetSettings(keys) {
				set((s) => ({
					settings: keys ? { ...s.settings, ...Object.fromEntries(keys.map((k) => [k, DEFAULT_SETTINGS[k]])) } : { ...DEFAULT_SETTINGS, onboarded: true, introSeen: true, lastVersion: s.settings.lastVersion },
				}));
			},
			setUI(patch) {
				set(patch);
			},
			focusAddress() {
				set((s) => ({ focusAddressSeq: s.focusAddressSeq + 1 }));
			},
			factoryReset() {
				localStorage.removeItem("equinox:v1");
				location.reload();
			},
			createWorkspace(w = {}) {
				const colors = ["#c9ccd4", "#7f9cff", "#5fe0b8", "#f2c48d", "#a99ae8", "#ff8f7a"];
				const ws: Workspace = { id: uid(), name: `Workspace ${get().workspaces.length + 1}`, icon: "layers", color: colors[get().workspaces.length % colors.length], isolated: false, ...w };
				set((s) => ({ workspaces: [...s.workspaces, ws] }));
				return ws.id;
			},
			updateWorkspace(id, patch) {
				set((s) => ({ workspaces: s.workspaces.map((w) => (w.id === id ? { ...w, ...patch } : w)) }));
			},
			removeWorkspace(id) {
				const s = get();
				if (s.workspaces.length < 2) return;
				const fallback = s.workspaces.find((w) => w.id !== id)!.id;
				if (s.activeWorkspace === id) s.switchWorkspace(fallback);
				set((st) => ({ workspaces: st.workspaces.filter((w) => w.id !== id), tabs: st.tabs.filter((t) => t.workspaceId !== id) }));
			},
			switchWorkspace(id) {
				const s = get();
				if (id === s.activeWorkspace || !s.workspaces.some((w) => w.id === id)) return;
				const ws = s.workspaces.find((w) => w.id === id)!;
				let tabs = s.tabs;
				let target = ws.lastActiveId ? tabs.find((t) => t.id === ws.lastActiveId && t.workspaceId === id) : undefined;
				if (!target) target = tabs.find((t) => t.workspaceId === id);
				if (!target) {
					target = homeTab(id);
					tabs = [...tabs, target];
				}
				const targetId = target.id;
				set({
					tabs: tabs.map((t) => (t.id === targetId ? { ...t, suspended: false, lastActive: Date.now() } : t)),
					activeWorkspace: id,
					activeId: targetId,
					split: null,
					workspaces: s.workspaces.map((w) => (w.id === s.activeWorkspace ? { ...w, lastActiveId: s.activeId } : w)),
				});
			},
			moveTabToWorkspace(tabId, wsId) {
				const t = get().tabs.find((x) => x.id === tabId);
				if (!t || t.workspaceId === wsId) return;
				const leavingActive = get().activeId === tabId;
				set((s) => {
					let tabs = s.tabs.map((x) => (x.id === tabId ? { ...x, workspaceId: wsId, groupId: undefined } : x));
					if (!tabs.some((x) => x.workspaceId === t.workspaceId)) tabs = [...tabs, homeTab(t.workspaceId)];
					return { tabs };
				});
				if (leavingActive) set({ activeId: get().tabs.find((x) => x.workspaceId === t.workspaceId)!.id, split: null });
			},
			setSplit(split) {
				set({ split });
			},
			saveSnapshot(name) {
				const s = get();
				const tabs = s.tabs.filter((t) => t.workspaceId === s.activeWorkspace && !t.private && t.url !== HOME).map((t) => ({ url: t.url, title: t.title }));
				set({ snapshots: [{ id: uid(), name: name.slice(0, 60) || "Snapshot", createdAt: Date.now(), tabs }, ...s.snapshots].slice(0, 30) });
			},
			restoreSnapshot(id) {
				const snap = get().snapshots.find((x) => x.id === id);
				if (!snap) return;
				for (const t of snap.tabs) get().newTab(t.url, { background: true });
			},
			removeSnapshot(id) {
				set((s) => ({ snapshots: s.snapshots.filter((x) => x.id !== id) }));
			},
			setSiteZoom(host, zoom) {
				set((s) => {
					const next = { ...s.siteZoom };
					if (Math.abs(zoom - 1) < 0.01) delete next[host];
					else next[host] = Math.round(zoom * 100) / 100;
					return { siteZoom: next };
				});
			},
			saveTheme(t) {
				set((s) => ({ customThemes: [...s.customThemes.filter((x) => x.id !== t.id), t].slice(-40) }));
			},
			removeTheme(id) {
				set((s) => ({ customThemes: s.customThemes.filter((x) => x.id !== id) }));
			},
		}),
		{
			name: profileKey("equinox:v1"),
			version: 3,
			migrate: (persisted, version) => {
				const p = persisted as Partial<State> | undefined;
				// 3.2: the Shirasaya video replaced Gargantua as the default wallpaper.
				if (version < 3 && p?.settings?.wallpaper?.id === "gargantua") p.settings.wallpaper.id = "shirasaya";
				return p as never;
			},
			storage: createJSONStorage(() => localStorage),
			partialize: (s) => ({
				tabs: s.settings.startup === "restore" ? s.tabs.filter((t) => !t.private).map((t) => ({ ...t, loading: false, error: undefined, suspended: t.id !== s.activeId })) : [],
				groups: s.groups,
				activeId: s.activeId,
				closed: s.closed,
				history: s.history,
				searchHistory: s.searchHistory,
				bookmarks: s.bookmarks,
				shortcuts: s.shortcuts,
				settings: s.settings,
				workspaces: s.workspaces,
				activeWorkspace: s.activeWorkspace,
				split: s.settings.startup === "restore" ? s.split : null,
				snapshots: s.snapshots,
				siteZoom: s.siteZoom,
				customThemes: s.customThemes,
			}),
			merge: (persisted, current) => {
				const p = (persisted || {}) as Partial<State>;
				const settings = { ...DEFAULT_SETTINGS, ...(p.settings || {}) };
				settings.keybinds = { ...DEFAULT_KEYBINDS, ...(p.settings?.keybinds || {}) };
				settings.trail = { ...DEFAULT_SETTINGS.trail, ...(p.settings?.trail || {}) };
				settings.graphics = { ...DEFAULT_SETTINGS.graphics, ...(p.settings?.graphics || {}) };
				settings.sceneCustom = { ...DEFAULT_SETTINGS.sceneCustom, ...(p.settings?.sceneCustom || {}) };
				settings.wallpaper = { ...DEFAULT_SETTINGS.wallpaper, ...(p.settings?.wallpaper || {}) };
				settings.glass = { ...DEFAULT_SETTINGS.glass, ...(p.settings?.glass || {}) };
				// 2.x scenes that 3.0 replaced: Eclipse became Event Horizon; a custom scene on a removed base falls back to Horizon.
				if ((settings.scene as string) === "eclipse") settings.scene = "eventhorizon";
				if (!["horizon", "orbit", "celestial"].includes(settings.sceneCustom.base)) settings.sceneCustom.base = "horizon";
				settings.blackhole = { ...(isHoleEnv(settings.scene) ? ENVIRONMENTS[settings.scene].s : DEFAULT_SETTINGS.blackhole), ...(p.settings?.blackhole || {}) };
				settings.palette = { ...DEFAULT_PALETTE, ...(p.settings?.palette || {}) };
				// 1.x stored a theme name and a background kind; map them onto 2.0's scene and palette.
				const legacy = p.settings as Record<string, unknown> | undefined;
				if (legacy && !("scene" in legacy) && "background" in legacy) {
					settings.scene = legacy.background === "image" ? "image" : legacy.background === "plain" ? "minimal" : legacy.background === "starfield" ? "celestial" : "horizon";
					settings.trail = { ...DEFAULT_SETTINGS.trail };
					settings.accentA = DEFAULT_SETTINGS.accentA;
					settings.accentB = DEFAULT_SETTINGS.accentB;
				}
				if (!PRESET_ORDER.includes(settings.graphics.preset as never) && settings.graphics.preset !== "custom") settings.graphics = { ...GRAPHICS_PRESETS.balanced };
				const workspaces = p.workspaces?.length ? p.workspaces : current.workspaces;
				const wsIds = new Set(workspaces.map((w) => w.id));
				let tabs = (p.tabs && p.tabs.length ? p.tabs : current.tabs).map((t) => (wsIds.has(t.workspaceId) ? t : { ...t, workspaceId: workspaces[0].id }));
				let activeId = p.activeId && tabs.some((t) => t.id === p.activeId) ? p.activeId : tabs[0].id;
				if (settings.startup !== "restore" || !p.tabs?.length) {
					tabs = current.tabs.map((t) => ({ ...t, workspaceId: workspaces[0].id }));
					activeId = tabs[0].id;
					if (settings.startup === "url" && /^https?:\/\//.test(settings.startupUrl)) tabs = [{ ...tabs[0], url: settings.startupUrl, title: settings.startupUrl, loading: true }];
				}
				const activeWorkspace = tabs.find((t) => t.id === activeId)!.workspaceId;
				// Apply history retention on load.
				const cutoff = settings.historyRetentionDays ? Date.now() - settings.historyRetentionDays * 86400_000 : 0;
				const history = (p.history || []).filter((h) => h.visitedAt >= cutoff);
				const sp = p.split as State["split"] | undefined;
				const split = sp && sp.a && tabs.some((t) => t.id === sp.a) && tabs.some((t) => t.id === sp.b) ? sp : null;
				return { ...current, ...p, settings, tabs, activeId, activeWorkspace, workspaces, split, history, panel: null, paletteOpen: false, findOpen: false };
			},
		},
	),
);

export const activeTab = () => {
	const s = useStore.getState();
	return s.tabs.find((t) => t.id === s.activeId)!;
};

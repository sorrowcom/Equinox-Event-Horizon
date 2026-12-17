// Settings: searchable, with animated section navigation, live preview and per-setting reset.
import { AnimatePresence, motion } from "motion/react";
import { withUndo } from "../lib/undo";
import { Palette as PaletteIcon, Compass, ShieldCheck, Gauge, Wrench, Search, RotateCcw, Settings as SettingsIcon, Download, Upload, AppWindow, Maximize2, MonitorDown, Trash2, Accessibility as AccessibilityIcon, Users, Check } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { DEFAULT_KEYBINDS, DEFAULT_SETTINGS, GRAPHICS_PRESETS, PRESET_ORDER, useStore, type Settings as S, type SceneId, type TrailMode } from "../state/store";
import { PRESET_THEMES } from "../lib/themes";
import { DEFAULT_QUICK, SITES } from "../lib/sites";
import { Kbd, Segmented, Select, Sheet, Slider, Switch } from "../components/ui/primitives";
import { SEARCH_ENGINES } from "../lib/url";
import { ACTIONS, comboOf, toggleFullscreen } from "../browser/actions";
import { deviceProfile, lowEndDevice } from "../lib/perf";
import { Logo } from "../components/ui/Logo";
import { toast } from "../components/ui/toast";
import { downloadFile } from "../lib/io";
import { listBackups, restoreBackup } from "../lib/backup";
import { clearProxyData, engineState } from "../proxy/engine";
import { DiagnosticsBlock, resetServiceWorker } from "./Help";
import { useStatus } from "../lib/status";
import { canInstall, promptInstall, openStandaloneWindow } from "../lib/pwa";
import { ACTIVE_PROFILE, createProfile, deleteProfile, listProfiles, renameProfile, switchProfile } from "../lib/profiles";
import { useWidgets } from "../home/widgetState";
import { sanitizeThemeValues, type ThemeDef } from "../lib/themes";

type Row = { id: string; section: string; label: string; desc?: string; keys?: string; control: ReactNode; reset?: (keyof S)[] };

const SECTIONS = [
	{ id: "appearance", label: "Appearance", icon: PaletteIcon },
	{ id: "browsing", label: "Browsing", icon: Compass },
	{ id: "privacy", label: "Privacy & security", icon: ShieldCheck },
	{ id: "performance", label: "Performance", icon: Gauge },
	{ id: "accessibility", label: "Accessibility", icon: AccessibilityIcon },
	{ id: "profiles", label: "Profiles", icon: Users },
	{ id: "advanced", label: "Advanced", icon: Wrench },
] as const;

const ACCENTS = [
	{ a: "#aab6cc", b: "#eadcc2", name: "Shirasaya" },
	{ a: "#c9ccd3", b: "#f3f1ec", name: "Silver" },
	{ a: "#8fb3d9", b: "#c9e2f5", name: "Glacier" },
	{ a: "#b7a3e0", b: "#e6d6f2", name: "Twilight" },
	{ a: "#9fcbb4", b: "#e3efd8", name: "Aurora" },
	{ a: "#d9a38f", b: "#f2dcc9", name: "Ember" },
];

function KeyRecorder({ action }: { action: string }) {
	const combo = useStore((s) => s.settings.keybinds[action]);
	const setSettings = useStore((s) => s.setSettings);
	const binds = useStore((s) => s.settings.keybinds);
	const [rec, setRec] = useState(false);
	useEffect(() => {
		if (!rec) return;
		const k = (e: KeyboardEvent) => {
			if (["Control", "Alt", "Shift", "Meta"].includes(e.key)) return;
			e.preventDefault();
			e.stopPropagation();
			if (e.key === "Escape") return setRec(false);
			const c = comboOf(e);
			const clash = Object.entries(binds).find(([a, v]) => v === c && a !== action);
			setSettings({ keybinds: { ...binds, [action]: c, ...(clash ? { [clash[0]]: "" } : {}) } });
			if (clash) toast(`Removed ${c} from “${ACTIONS[clash[0]]?.label}”`);
			setRec(false);
		};
		addEventListener("keydown", k, true);
		return () => removeEventListener("keydown", k, true);
	}, [rec, action, binds, setSettings]);
	return (
		<button onClick={() => setRec(true)} className={`flex h-7 min-w-[120px] items-center justify-end rounded-[var(--radius-sm)] px-2 ${rec ? "bg-penumbra text-dawn" : "hover:bg-umbra-2"}`} aria-label={`Change shortcut for ${ACTIONS[action].label}`}>
			{rec ? <span className="text-[length:calc(12px*var(--text,1))]">Press keys…</span> : combo ? <Kbd combo={combo} /> : <span className="text-[length:calc(12px*var(--text,1))] text-mute">Not set</span>}
		</button>
	);
}

function Preview() {
	const st = useStore((s) => s.settings);
	return (
		<div className="relative mb-2 overflow-hidden rounded-[var(--radius-md)] bg-void p-4 hairline" aria-label="Appearance preview">
			<div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-[radial-gradient(60%_80%_at_50%_100%,color-mix(in_oklab,var(--accent-a)_20%,transparent),transparent)]" />
			<div className="relative flex items-center gap-3">
				<Logo size={30} glow />
				<div className="flex-1">
					<div className="flex gap-1">
						<span className="relative flex h-6 items-center gap-1.5 rounded-[calc(5px*var(--corner,1))] bg-penumbra px-2 text-[length:calc(11.5px*var(--text,1))]">
							<Logo size={11} /> New tab
							<span className="equinox-line absolute -bottom-1 left-1.5 right-1.5 h-[1.5px] rounded-full" />
						</span>
						<span className="flex h-6 items-center px-2 text-[length:calc(11.5px*var(--text,1))] text-silver">Wikipedia</span>
					</div>
					<div className="mt-2 h-6 rounded-[calc(5px*var(--corner,1))] bg-umbra-2 hairline" />
				</div>
			</div>
			<p className="relative mt-3 text-[length:calc(11px*var(--text,1))] text-mute">
				Theme {[...PRESET_THEMES, ...useStore.getState().customThemes].find((t) => t.id === st.themeId)?.name || "Custom"}, density {st.density}, zoom {Math.round(st.uiScale * 100)}%
			</p>
		</div>
	);
}

function useRows(): Row[] {
	const st = useStore((s) => s.settings);
	const set = useStore((s) => s.setSettings);
	const s = useStore.getState;
	const status = useStatus();
	const profile = useMemo(() => deviceProfile(), []);
	const trail = (p: Partial<S["trail"]>) => set({ trail: { ...st.trail, ...p } });
	const gfx = (p: Partial<S["graphics"]>) => set({ graphics: { ...st.graphics, ...p, preset: "custom" } });
	const [swInfo, setSwInfo] = useState("Checking…");
	useEffect(() => {
		navigator.serviceWorker?.getRegistration("/").then((r) => setSwInfo(r?.active ? `Active, scope ${new URL(r.scope).pathname}` : "Not registered")).catch(() => setSwInfo("Unavailable"));
	}, []);
	const btn = "flex h-8 items-center gap-2 rounded-[var(--radius-sm)] px-3 text-[length:calc(12.5px*var(--text,1))] hairline hover:bg-umbra-2";

	return [
		// Appearance
		{ id: "preview", section: "appearance", label: "Preview", control: null },
		{
			id: "theme",
			section: "appearance",
			label: "Theme",
			desc: "Colours, scene, font and motion together. The Workshop has previews, editing, sharing and wallpapers.",
			keys: "dark light obsidian midnight platinum eclipse celestial aurora monochrome singularity colour palette",
			reset: ["themeId", "palette", "light", "accentA", "accentB", "scene", "font"],
			control: (
				<div className="flex items-center gap-2">
					<Select label="Theme" value={st.themeId} onChange={(v) => { const t = [...PRESET_THEMES, ...s().customThemes].find((x) => x.id === v); if (t) set({ ...t.values, themeId: t.id }); }} options={[...PRESET_THEMES, ...useStore.getState().customThemes].map((t) => ({ value: t.id, label: t.name }))} />
					<button className={btn} onClick={() => s().setUI({ panel: "themes" })}><PaletteIcon size={13} /> Workshop</button>
				</div>
			),
		},
		{
			id: "accent",
			section: "appearance",
			label: "Accent",
			desc: "Used for the logo ring, scenes and focus outlines.",
			keys: "color colour",
			reset: ["accentA", "accentB"],
			control: (
				<div className="flex items-center gap-1.5">
					{ACCENTS.map((a) => (
						<button key={a.name} title={a.name} aria-label={`${a.name} accent`} aria-pressed={st.accentA === a.a} onClick={() => set({ accentA: a.a, accentB: a.b })} className={`size-6 rounded-full ${st.accentA === a.a ? "ring-2 ring-corona ring-offset-2 ring-offset-umbra" : ""}`} style={{ background: `linear-gradient(135deg, ${a.a}, ${a.b})` }} />
					))}
					<input type="color" aria-label="Custom accent" value={st.accentB} onChange={(e) => set({ accentB: e.target.value })} className="size-6 cursor-pointer rounded-full border-0 bg-transparent" />
				</div>
			),
		},
		{ id: "scene", section: "appearance", label: "Home scene", desc: "The animated background on the home page. Scenes pause while you browse a site.", keys: "background wallpaper globe planet eclipse orbit celestial singularity horizon minimal image", reset: ["scene", "backgroundImage"], control: <Select<SceneId> label="Home scene" value={st.scene} onChange={(v) => set({ scene: v })} options={[{ value: "eventhorizon", label: "Event Horizon" }, { value: "singularity", label: "Singularity" }, { value: "void", label: "Void" }, { value: "accretion", label: "Accretion" }, { value: "celestial", label: "Celestial" }, { value: "horizon", label: "Horizon (planet)" }, { value: "orbit", label: "Orbit (globe)" }, { value: "minimal", label: "Minimal" }, { value: "custom", label: "Custom" }, { value: "image", label: "Your image or video" }]} /> },
		{ id: "studio", section: "appearance", label: "Singularity Studio", desc: "Tune the black hole: disk colours, rotation, camera angle, lensing, bloom, dust, stars and shader quality.", keys: "black hole accretion disk lensing bloom studio", control: <button onClick={() => useStore.getState().setUI({ panel: "studio" })} className="h-8 rounded-[var(--radius-sm)] px-3 text-[length:calc(12.5px*var(--text,1))] text-corona hairline hover:bg-umbra-2">Open studio</button> },
		...(st.scene === "image"
			? [
					{
						id: "bgimg",
						section: "appearance",
						label: "Background image",
						desc: "Choose an image from your device (under 3 MB). It stays in this browser.",
						control: (
							<label className={`${btn} cursor-pointer`}>
								<Upload size={13} /> Choose image
								<input
									type="file"
									accept="image/*"
									className="sr-only"
									onChange={(e) => {
										const f = e.target.files?.[0];
										if (!f) return;
										if (f.size > 3_000_000) return toast("Choose an image under 3 MB", { kind: "error" });
										const r = new FileReader();
										r.onload = () => set({ backgroundImage: String(r.result) });
										r.readAsDataURL(f);
									}}
								/>
							</label>
						),
					} as Row,
				]
			: []),
		...(st.scene === "custom"
			? ([
					{ id: "scbase", section: "appearance", label: "Custom scene: based on", keys: "scene", control: <Select label="Custom scene base" value={st.sceneCustom.base} onChange={(v) => set({ sceneCustom: { ...st.sceneCustom, base: v } })} options={[{ value: "horizon", label: "Horizon" }, { value: "orbit", label: "Orbit" }, { value: "celestial", label: "Celestial" }]} /> },
					{ id: "sccolors", section: "appearance", label: "Custom scene: colours", keys: "scene", control: <div className="flex gap-2">{(["colorA", "colorB"] as const).map((k) => <input key={k} type="color" aria-label={`Scene ${k === "colorA" ? "main" : "highlight"} colour`} value={st.sceneCustom[k]} onChange={(e) => set({ sceneCustom: { ...st.sceneCustom, [k]: e.target.value } })} className="h-7 w-10 cursor-pointer rounded border-0 bg-transparent" />)}</div> },
					{ id: "scparticles", section: "appearance", label: "Custom scene: particles", keys: "scene", control: <Slider label="Scene particles" value={st.sceneCustom.particles} onChange={(v) => set({ sceneCustom: { ...st.sceneCustom, particles: v } })} /> },
					{ id: "scspeed", section: "appearance", label: "Custom scene: speed", keys: "scene", control: <Slider label="Scene speed" min={0} max={2} value={st.sceneCustom.speed} onChange={(v) => set({ sceneCustom: { ...st.sceneCustom, speed: v } })} format={(v) => `${v.toFixed(1)}x`} /> },
					{ id: "scglow", section: "appearance", label: "Custom scene: glow", keys: "scene", control: <Slider label="Scene glow" min={0} max={1.5} value={st.sceneCustom.glow} onChange={(v) => set({ sceneCustom: { ...st.sceneCustom, glow: v } })} /> },
					{ id: "scstars", section: "appearance", label: "Custom scene: stars", keys: "scene", control: <Slider label="Scene stars" value={st.sceneCustom.stars} onChange={(v) => set({ sceneCustom: { ...st.sceneCustom, stars: v } })} /> },
				] as Row[])
			: []),
		{ id: "font", section: "appearance", label: "Interface font", keys: "typography typeface", reset: ["font"], control: <Segmented label="Font" value={st.font} onChange={(v) => set({ font: v })} options={[{ value: "geist", label: "Geist" }, { value: "system", label: "System" }, { value: "mono", label: "Mono" }, { value: "serif", label: "Serif" }]} /> },
		{ id: "tabstyle", section: "appearance", label: "Tab style", keys: "tabs", reset: ["tabStyle"], control: <Segmented label="Tab style" value={st.tabStyle} onChange={(v) => set({ tabStyle: v })} options={[{ value: "pill", label: "Pill" }, { value: "line", label: "Underline" }, { value: "minimal", label: "Minimal" }]} /> },
		{ id: "surface", section: "appearance", label: "Interface surfaces", desc: "Liquid glass makes panels, menus, the search bar and the dock clear, so the wallpaper shows through. Solid is easier to read and lighter on weak devices. Lite mode always uses solid.", keys: "glass transparent liquid blur", reset: ["surface"], control: <Segmented label="Interface surfaces" value={st.surface} onChange={(v) => set({ surface: v })} options={[{ value: "liquid", label: "Liquid glass" }, { value: "solid", label: "Solid" }]} /> },
		{ id: "toolbarstyle", section: "appearance", label: "Toolbar", keys: "glass blur", reset: ["toolbarStyle"], control: <Segmented label="Toolbar style" value={st.toolbarStyle} onChange={(v) => set({ toolbarStyle: v })} options={[{ value: "solid", label: "Solid" }, { value: "glass", label: "Glass" }]} /> },
		{ id: "compact", section: "appearance", label: "Compact layout", desc: "A shorter tab bar and address bar.", keys: "small dense", reset: ["compactMode"], control: <Switch label="Compact layout" checked={st.compactMode} onChange={(v) => set({ compactMode: v })} /> },
		{ id: "hover", section: "appearance", label: "Hover effects", desc: "Magnetic buttons, cursor lighting and tilting tiles.", keys: "magnetic spotlight tilt", reset: ["hoverEffects"], control: <Segmented label="Hover effects" value={st.hoverEffects} onChange={(v) => set({ hoverEffects: v })} options={[{ value: "full", label: "Full" }, { value: "subtle", label: "Subtle" }, { value: "off", label: "Off" }]} /> },
		{
			id: "trailmode",
			section: "appearance",
			label: "Cursor effect",
			desc: "Off automatically on touch screens and with reduced motion.",
			keys: "mouse pointer particles trail comet ribbon glow orbit stardust",
			reset: ["trail"],
			control: <Select<TrailMode> label="Cursor effect" value={st.trail.mode} onChange={(v) => trail({ mode: v })} options={[{ value: "stardust", label: "Stardust" }, { value: "particles", label: "Particle trail" }, { value: "comet", label: "Comet" }, { value: "ribbon", label: "Fluid ribbon" }, { value: "glow", label: "Soft glow" }, { value: "orbit", label: "Orbit" }, { value: "minimal", label: "Minimal" }, { value: "off", label: "Off" }]} />,
		},
		...(st.trail.mode !== "off"
			? ([
					{ id: "trailcolor", section: "appearance", label: "Cursor effect colour", keys: "cursor trail", control: <input type="color" aria-label="Cursor effect colour" value={st.trail.color} onChange={(e) => trail({ color: e.target.value })} className="h-7 w-10 cursor-pointer rounded border-0 bg-transparent" /> },
					...([
						["length", "Length"],
						["density", "Density"],
						["size", "Size"],
						["speed", "Speed"],
						["glow", "Glow"],
						["opacity", "Opacity"],
						["fade", "Fade"],
					] as const).map(([k, label]) => ({ id: `trail-${k}`, section: "appearance", label: `Cursor effect ${label.toLowerCase()}`, keys: "cursor trail", control: <Slider label={`Cursor effect ${label.toLowerCase()}`} value={st.trail[k]} onChange={(v) => trail({ [k]: v })} /> })),
				] as Row[])
			: []),
		{ id: "motion", section: "appearance", label: "Animation intensity", keys: "motion speed", reset: ["motionIntensity"], control: <Slider label="Animation intensity" value={st.motionIntensity} onChange={(v) => set({ motionIntensity: v })} format={(v) => `${Math.round(v * 100)}%`} /> },
		{ id: "density", section: "appearance", label: "Interface density", keys: "compact spacing", reset: ["density"], control: <Segmented label="Density" value={st.density} onChange={(v) => set({ density: v })} options={[{ value: "compact", label: "Compact" }, { value: "comfortable", label: "Comfortable" }]} /> },
		{ id: "zoom", section: "appearance", label: "Interface zoom", desc: "Scales Shirasaya itself, not the websites you visit.", keys: "size scale font typography", reset: ["uiScale"], control: <Slider label="Interface zoom" min={0.8} max={1.3} step={0.05} value={st.uiScale} onChange={(v) => set({ uiScale: v })} format={(v) => `${Math.round(v * 100)}%`} /> },
		{ id: "tabwidth", section: "appearance", label: "Tab width", reset: ["tabWidth"], control: <Segmented label="Tab width" value={st.tabWidth} onChange={(v) => set({ tabWidth: v })} options={[{ value: "compact", label: "Compact" }, { value: "regular", label: "Regular" }, { value: "wide", label: "Wide" }]} /> },
		{ id: "shortcutstyle", section: "appearance", label: "Shortcut style", reset: ["shortcutStyle"], control: <Segmented label="Shortcut style" value={st.shortcutStyle} onChange={(v) => set({ shortcutStyle: v })} options={[{ value: "tiles", label: "Tiles" }, { value: "minimal", label: "Minimal" }]} /> },
		{ id: "transitions", section: "appearance", label: "Transition speed", keys: "animation duration", reset: ["transitionSpeed"], control: <Slider label="Transition speed" min={0.5} max={2} step={0.1} value={st.transitionSpeed} onChange={(v) => set({ transitionSpeed: v })} format={(v) => `${v.toFixed(1)}x`} /> },
		{ id: "intro", section: "appearance", label: "Opening animation", desc: "Click or press any key to skip it. The full version plays once; later launches can use the short one.", keys: "startup intro splash cinematic", reset: ["intro", "introStyle"], control: <div className="flex gap-2"><Select label="Opening animation" value={st.intro} onChange={(v) => set({ intro: v })} options={[{ value: "always", label: "Every launch" }, { value: "first", label: "First visit only" }, { value: "never", label: "Never" }]} />{st.intro !== "never" && <Segmented label="Intro length" value={st.introStyle} onChange={(v) => set({ introStyle: v })} options={[{ value: "short", label: "Short" }, { value: "cinematic", label: "Full" }]} />}</div> },
		{ id: "homeqa", section: "appearance", label: "Home: quick access", keys: "layout shortcuts", control: <Switch label="Quick access" checked={st.homeShowQuickAccess} onChange={(v) => set({ homeShowQuickAccess: v })} /> },
		{ id: "homerecent", section: "appearance", label: "Home: recent sites", keys: "layout", control: <Switch label="Recent sites" checked={st.homeShowRecent} onChange={(v) => set({ homeShowRecent: v })} /> },
		{ id: "homestatus", section: "appearance", label: "Home: status line", keys: "layout server", control: <Switch label="Status line" checked={st.homeShowStatus} onChange={(v) => set({ homeShowStatus: v })} /> },

		// Browsing
		{ id: "engine", section: "browsing", label: "Search engine", desc: "Startpage and Bing returned results in Shirasaya's tests. Google, DuckDuckGo and Brave Search showed bot checks or errors.", keys: "default search", reset: ["searchEngine"], control: <Select label="Search engine" value={st.searchEngine} onChange={(v) => set({ searchEngine: v })} options={Object.entries(SEARCH_ENGINES).map(([k, v]) => ({ value: k as S["searchEngine"], label: v.name }))} /> },
		{ id: "suggest", section: "browsing", label: "Search suggestions", desc: "Sends what you type to DuckDuckGo's suggestion service through the Shirasaya server.", reset: ["searchSuggestions"], control: <Switch label="Search suggestions" checked={st.searchSuggestions} onChange={(v) => set({ searchSuggestions: v })} /> },
		{ id: "startup", section: "browsing", label: "On startup", keys: "session restore homepage", reset: ["startup", "startupUrl"], control: <Select label="On startup" value={st.startup} onChange={(v) => set({ startup: v })} options={[{ value: "restore", label: "Restore last session" }, { value: "home", label: "Open the home page" }, { value: "url", label: "Open a page" }]} /> },
		...(st.startup === "url" ? [{ id: "startupurl", section: "browsing", label: "Startup page", keys: "homepage", control: <input value={st.startupUrl} onChange={(e) => set({ startupUrl: e.target.value.slice(0, 2000) })} placeholder="https://en.wikipedia.org" aria-label="Startup page address" className="h-8 w-64 rounded-[var(--radius-sm)] bg-umbra-2 px-2.5 font-mono text-[length:calc(12px*var(--text,1))] outline-none hairline focus:bg-penumbra" /> } as Row] : []),
		{ id: "vtabs", section: "browsing", label: "Vertical tabs", keys: "sidebar", reset: ["verticalTabs"], control: <Switch label="Vertical tabs" checked={st.verticalTabs} onChange={(v) => set({ verticalTabs: v })} /> },
		{ id: "bmbar", section: "browsing", label: "Bookmarks bar", reset: ["showBookmarksBar"], control: <Switch label="Bookmarks bar" checked={st.showBookmarksBar} onChange={(v) => set({ showBookmarksBar: v })} /> },
		{ id: "closemany", section: "browsing", label: "Confirm before closing many tabs", keys: "tab behavior", reset: ["confirmCloseMany"], control: <Switch label="Confirm closing" checked={st.confirmCloseMany} onChange={(v) => set({ confirmCloseMany: v })} /> },
		{
			id: "quickaccess",
			section: "browsing",
			label: "Quick access",
			desc: "Restore the default shortcuts on the home page.",
			control: (
				<button
					className={btn}
					onClick={() => {
						s().setShortcuts(DEFAULT_QUICK.map((id) => SITES.find((x) => x.id === id)!).map((x) => ({ id: x.id, title: x.name, url: x.url, icon: x.icon, pinned: true, favorite: false })));
						toast("Quick access restored");
					}}
				>
					<RotateCcw size={13} /> Restore defaults
				</button>
			),
		},
		{ id: "downloads", section: "browsing", label: "Downloads", desc: "Downloads go to your browser's download manager and its download folder.", control: null },
		...Object.keys(ACTIONS).map((a) => ({ id: `kb-${a}`, section: "browsing", label: ACTIONS[a].label, keys: "keyboard shortcut hotkey keybind", control: <KeyRecorder action={a} /> }) as Row),
		{ id: "kbreset", section: "browsing", label: "Reset keyboard shortcuts", keys: "keyboard", control: <button className={btn} onClick={() => set({ keybinds: DEFAULT_KEYBINDS })}><RotateCcw size={13} /> Reset shortcuts</button> },

		// Privacy
		{ id: "privdefault", section: "privacy", label: "Open new tabs as private", desc: "New blank tabs start private. Private tabs keep no history and discard cookies when closed.", keys: "incognito", reset: ["openPrivateByDefault"], control: <Switch label="Private by default" checked={st.openPrivateByDefault} onChange={(v) => set({ openPrivateByDefault: v })} /> },
		{ id: "keephistory", section: "privacy", label: "Save browsing history", reset: ["keepHistory"], control: <Switch label="Save history" checked={st.keepHistory} onChange={(v) => set({ keepHistory: v })} /> },
		{ id: "keepsearch", section: "privacy", label: "Save search history", reset: ["keepSearchHistory"], control: <Switch label="Save searches" checked={st.keepSearchHistory} onChange={(v) => set({ keepSearchHistory: v })} /> },
		{ id: "retention", section: "privacy", label: "Keep history for", keys: "retention delete", reset: ["historyRetentionDays"], control: <Select label="Keep history for" value={String(st.historyRetentionDays) as "0"} onChange={(v) => set({ historyRetentionDays: Number(v) })} options={[{ value: "1" as "0", label: "1 day" }, { value: "7" as "0", label: "7 days" }, { value: "30" as "0", label: "30 days" }, { value: "90" as "0", label: "90 days" }, { value: "0", label: "Forever" }]} /> },
		{ id: "clearhist", section: "privacy", label: "Clear browsing history", control: <button className={btn} onClick={() => withUndo(["history"], () => s().clearHistory(), "History cleared")}><Trash2 size={13} /> Clear history</button> },
		{ id: "clearsearch", section: "privacy", label: "Clear search history", control: <button className={btn} onClick={() => (s().clearSearchHistory(), toast("Search history cleared"))}><Trash2 size={13} /> Clear searches</button> },
		{ id: "clearsession", section: "privacy", label: "Clear site data", desc: "Removes cookies, caches and storage that proxied sites saved. You'll be signed out of sites.", keys: "cookies cache session", control: <button className={btn} onClick={async () => { await clearProxyData(); toast("Site data cleared", { kind: "success" }); }}><Trash2 size={13} /> Clear site data</button> },
		{ id: "sessions", section: "privacy", label: "Saved session", desc: `${useStore.getState().tabs.filter((t) => !t.private).length} tabs will be restored next time. Private tabs are never saved.`, keys: "session management restore", control: <button className={btn} onClick={() => { useStore.setState({ closed: [] }); set({ startup: "home" }); toast("Session won't be restored"); }}>Forget session</button> },
		{ id: "perms", section: "privacy", label: "Site permissions", desc: "Camera, microphone, location, USB and payment access are blocked for every proxied site.", keys: "camera microphone location", control: null },
		{ id: "privacyinfo", section: "privacy", label: "What the server sees", desc: "The Shirasaya server relays your traffic, so it can see which sites you visit. It doesn't log page addresses. Your network and the sites themselves can still see your activity; Shirasaya isn't an anonymity tool.", control: null },

		// Performance
		{ id: "lite", section: "performance", label: "Lite mode", desc: `For devices that can barely run anything: no blur, no video or 3D scenes (a still frame instead), minimal motion and no cursor trail. Automatic turns it on for weak devices${lowEndDevice() ? ", and this one qualifies, so it's on now" : "; this device doesn't need it"}, and again if frames stay slow.`, keys: "low end slow old phone chromebook battery fast", reset: ["lite"], control: <Segmented label="Lite mode" value={st.lite} onChange={(v) => set({ lite: v })} options={[{ value: "auto", label: "Automatic" }, { value: "on", label: "On" }, { value: "off", label: "Off" }]} /> },
		{ id: "preset", section: "performance", label: "Graphics", desc: `Recommended for this device: ${profile.recommended} (${profile.cores} cores, ${profile.memory}+ GB${profile.touch ? ", touch" : ""}). Ultra performance turns off WebGL scenes entirely.`, keys: "quality preset gpu ultra", reset: ["graphics"], control: <Select label="Graphics preset" value={st.graphics.preset} onChange={(v) => v !== "custom" && set({ graphics: { ...GRAPHICS_PRESETS[v as (typeof PRESET_ORDER)[number]] } })} options={[{ value: "ultra-performance", label: "Ultra performance" }, { value: "performance", label: "Performance" }, { value: "balanced", label: "Balanced" }, { value: "quality", label: "Quality" }, { value: "ultra", label: "Ultra quality" }, { value: "custom", label: "Custom" }]} /> },
		{ id: "particles", section: "performance", label: "Particle quality", keys: "graphics", control: <Slider label="Particle quality" value={st.graphics.particles} onChange={(v) => gfx({ particles: v })} /> },
		{ id: "globeq", section: "performance", label: "Globe detail", keys: "graphics", control: <Segmented label="Globe detail" value={st.graphics.globeQuality} onChange={(v) => gfx({ globeQuality: v })} options={[{ value: "low", label: "Low" }, { value: "medium", label: "Medium" }, { value: "high", label: "High" }, { value: "ultra", label: "Ultra" }]} /> },
		{ id: "dpr", section: "performance", label: "Render resolution", keys: "graphics pixel ratio", control: <Slider label="Render resolution" min={0.75} max={2} step={0.25} value={st.graphics.dpr} onChange={(v) => gfx({ dpr: v })} format={(v) => `${v}x`} /> },
		{ id: "adapt", section: "performance", label: "Adapt automatically", desc: "Lowers render resolution when frames slow down, then steps the preset down if that isn't enough.", control: <Switch label="Adapt automatically" checked={st.graphics.autoAdapt} onChange={(v) => set({ graphics: { ...st.graphics, autoAdapt: v } })} /> },
		{ id: "datasaver", section: "performance", label: "Data saver", desc: "Uses less data: wallpapers hold a still frame, the Workshop shows stills instead of video previews, address bar suggestions are off, and weather updates only when you ask. Automatic follows your browser's Save-Data setting. Sites you visit load as usual.", keys: "mobile data metered bandwidth save", reset: ["dataSaver"], control: <Segmented label="Data saver" value={st.dataSaver} onChange={(v) => set({ dataSaver: v })} options={[{ value: "auto", label: "Automatic" }, { value: "on", label: "On" }, { value: "off", label: "Off" }]} /> },
		{ id: "textsize", section: "accessibility", label: "Text size", desc: "Makes Shirasaya's text larger or smaller without changing anything else. To change websites' text, use page zoom (Ctrl and +).", keys: "font large small read", reset: ["textScale"], control: <Slider label="Text size" min={0.85} max={1.5} step={0.05} value={st.textScale} onChange={(v) => set({ textScale: v })} format={(v) => `${Math.round(v * 100)}%`} /> },
		{ id: "contrast", section: "accessibility", label: "High contrast", desc: "Brighter secondary text and lines, solid panels instead of glass, and a strong outline on whatever has keyboard focus. System follows your device's contrast setting.", keys: "vision low visibility outline focus", reset: ["contrast"], control: <Segmented label="High contrast" value={st.contrast} onChange={(v) => set({ contrast: v })} options={[{ value: "system", label: "System" }, { value: "high", label: "On" }, { value: "normal", label: "Off" }]} /> },
		{ id: "keyboard", section: "accessibility", label: "Keyboard", desc: "Tab and Shift+Tab reach every control; Enter or Space presses it and Escape closes panels. Ctrl+K opens the command palette, and every shortcut can be changed under Browsing.", keys: "keyboard navigation shortcuts focus", control: null },
		{ id: "reduced", section: "accessibility", label: "Reduced motion", keys: "animation accessibility", reset: ["reducedMotion"], control: <Segmented label="Reduced motion" value={st.reducedMotion} onChange={(v) => set({ reducedMotion: v })} options={[{ value: "system", label: "System" }, { value: "on", label: "On" }, { value: "off", label: "Off" }]} /> },
		{ id: "suspend", section: "performance", label: "Suspend background tabs after", desc: "Suspended tabs free their memory and reload when you return to them.", keys: "memory sleep", reset: ["suspendAfterMin"], control: <Select label="Suspend tabs" value={String(st.suspendAfterMin) as "0"} onChange={(v) => set({ suspendAfterMin: Number(v) })} options={[{ value: "5" as "0", label: "5 minutes" }, { value: "15" as "0", label: "15 minutes" }, { value: "30" as "0", label: "30 minutes" }, { value: "60" as "0", label: "1 hour" }, { value: "0", label: "Never" }]} /> },

		// Advanced
		{ id: "proxystatus", section: "advanced", label: "Proxy connection", desc: `Engine: ${engineState().state}. Server: ${status.online ? `online, ${status.latency} ms` : "unreachable"}. Transport: libcurl over Wisp.`, keys: "status network", control: null },
		{ id: "swinfo", section: "advanced", label: "Service worker", desc: swInfo, control: <button className={btn} onClick={resetServiceWorker}><RotateCcw size={13} /> Reset</button> },
		{ id: "diag", section: "advanced", label: "Network diagnostics", keys: "troubleshoot test", control: <DiagnosticsBlock /> },
		{ id: "version", section: "advanced", label: "Version", desc: `Shirasaya ${__APP_VERSION__}, server ${status.version || "unknown"}`, keys: "about update", control: null },
		{ id: "server", section: "advanced", label: "Server", desc: `${location.origin}${status.load ? `, load ${status.load}` : ""}`, control: null },
		{ id: "standalone", section: "advanced", label: "Open in its own window", desc: "Opens Shirasaya in a minimal popup window. Your browser may block popups; allow them for this site if nothing happens.", keys: "standalone popup window", control: <button className={btn} onClick={openStandaloneWindow}><AppWindow size={13} /> Open window</button> },
		{ id: "install", section: "advanced", label: "Install as an app", desc: canInstall() ? "Adds Shirasaya to your device like a regular app." : "Use your browser's Install or Add to Home Screen option. On iPhone and iPad: Share, then Add to Home Screen.", keys: "pwa", control: canInstall() ? <button className={btn} onClick={promptInstall}><MonitorDown size={13} /> Install</button> : null },
		{ id: "fullscreen", section: "advanced", label: "Fullscreen", keys: "presentation", control: <button className={btn} onClick={toggleFullscreen}><Maximize2 size={13} /> Toggle fullscreen</button> },
		{
			id: "export",
			section: "advanced",
			label: "Export settings",
			desc: "Settings, shortcuts, bookmarks, your themes and widgets as a JSON file. History is not included.",
			keys: "backup",
			control: (
				<button className={btn} onClick={() => { const { settings, shortcuts, bookmarks, customThemes } = s(); const { open, order, notes, todos, events, place, unit, zone } = useWidgets.getState(); downloadFile("shirasaya-settings.json", JSON.stringify({ app: "shirasaya", version: 2, settings, shortcuts, bookmarks, customThemes, widgets: { open, order, notes, todos, events, place, unit, zone } }, null, 2), "application/json"); }}>
					<Download size={13} /> Export
				</button>
			),
		},
		{
			id: "import",
			section: "advanced",
			label: "Import settings",
			keys: "restore backup",
			control: (
				<label className={`${btn} cursor-pointer`}>
					<Upload size={13} /> Import
					<input
						type="file"
						accept="application/json,.json"
						className="sr-only"
						onChange={async (e) => {
							const f = e.target.files?.[0];
							if (!f) return;
							try {
								const d = JSON.parse(await f.text());
								// Files from before the rename say "equinox".
								if (d.app !== "shirasaya" && d.app !== "equinox") throw new Error();
								const clean: Partial<S> = Object.fromEntries(Object.entries(d.settings || {}).filter(([k]) => k in DEFAULT_SETTINGS));
								set(clean);
								if (Array.isArray(d.shortcuts)) s().setShortcuts(d.shortcuts.filter((x: { url?: string }) => typeof x.url === "string" && /^https?:/.test(x.url)));
								if (Array.isArray(d.bookmarks)) s().setBookmarks(d.bookmarks.filter((x: { url?: string }) => typeof x.url === "string" && /^https?:/.test(x.url)));
								if (Array.isArray(d.customThemes))
									for (const t of d.customThemes.slice(0, 40) as ThemeDef[]) {
										try {
											if (typeof t?.id === "string" && typeof t.name === "string") s().saveTheme({ id: t.id.slice(0, 40), name: t.name.slice(0, 40), values: sanitizeThemeValues(t.values) });
										} catch {
											/* skip a theme that doesn't validate */
										}
									}
								if (d.widgets && typeof d.widgets === "object") importWidgets(d.widgets);
								toast("Settings imported", { kind: "success" });
							} catch {
								toast("That file isn't a Shirasaya settings export", { kind: "error" });
							}
						}}
					/>
				</label>
			),
		},
		{ id: "profiles", section: "profiles", label: "Profiles", desc: "Each profile has its own settings, tabs, history, bookmarks, shortcuts, widgets, AI chats and backups. Site cookies and sign-ins, saved wallpapers and the downloads list are shared by every profile in this browser. Switching reloads Shirasaya.", keys: "profile person account user switch", control: <ProfilesBlock /> },
		{ id: "autobackup", section: "advanced", label: "Automatic settings backup", desc: "Keeps the last 5 copies of your settings, shortcuts and bookmarks in this browser, saved once a day.", keys: "backup restore", reset: ["autoBackup"], control: <Switch label="Automatic backup" checked={st.autoBackup} onChange={(v) => set({ autoBackup: v })} /> },
		{ id: "backups", section: "advanced", label: "Restore a backup", keys: "backup restore", control: <BackupList /> },
		{ id: "resetall", section: "advanced", label: "Reset all settings", desc: "Keeps your history, bookmarks and shortcuts.", control: <button className={btn} onClick={() => confirm("Reset every setting to its default?") && (s().resetSettings(), toast("Settings reset"))}><RotateCcw size={13} /> Reset settings</button> },
		{ id: "factory", section: "advanced", label: "Factory reset", desc: "Erases everything Shirasaya stores in this browser: tabs, history, bookmarks, shortcuts and settings.", control: <button className={`${btn} text-danger`} onClick={async () => { if (confirm("Erase all Shirasaya data in this browser? This can't be undone.")) { await clearProxyData(); s().factoryReset(); } }}><Trash2 size={13} /> Erase everything</button> },
	];
}

/** Restores widget data from an export, keeping only values of the expected shape. */
function importWidgets(w: Record<string, unknown>) {
	const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : undefined);
	const arr = <T,>(v: unknown, ok: (x: Record<string, unknown>) => T | null) => (Array.isArray(v) ? (v.map((x) => (x && typeof x === "object" ? ok(x as Record<string, unknown>) : null)).filter(Boolean) as T[]) : undefined);
	const kinds = ["clock", "weather", "notes", "todo", "timer", "calendar", "music"];
	const patch = {
		open: typeof w.open === "boolean" ? w.open : undefined,
		order: Array.isArray(w.order) ? [...new Set(w.order.filter((k) => kinds.includes(k as string)))] : undefined,
		notes: str(w.notes, 20_000),
		todos: arr(w.todos, (x) => (typeof x.text === "string" ? { id: str(x.id, 20) || Math.random().toString(36).slice(2), text: x.text.slice(0, 200), done: !!x.done } : null)),
		events: arr(w.events, (x) => (typeof x.text === "string" && /^\d{4}-\d{2}-\d{2}$/.test(String(x.date)) ? { id: str(x.id, 20) || Math.random().toString(36).slice(2), date: String(x.date), time: /^\d{2}:\d{2}$/.test(String(x.time)) ? String(x.time) : "", text: x.text.slice(0, 120) } : null)),
		place: str(w.place, 80),
		unit: w.unit === "f" || w.unit === "c" ? w.unit : undefined,
		zone: str(w.zone, 64),
	};
	useWidgets.getState().set(Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) as never);
}

const profileBtn = "flex h-8 items-center gap-2 rounded-[var(--radius-sm)] px-3 text-[length:calc(12.5px*var(--text,1))] hairline hover:bg-umbra-2";

function ProfilesBlock() {
	const btn = profileBtn;
	const [reg, setReg] = useState(listProfiles);
	const [name, setName] = useState("");
	const [editing, setEditing] = useState<string | null>(null);
	const refresh = () => setReg(listProfiles());
	return (
		<div className="flex w-full max-w-[420px] flex-col gap-1.5">
			<ul className="flex flex-col gap-1" aria-label="Profiles">
				{reg.list.map((p) => (
					<li key={p.id} className="flex items-center gap-2 rounded-[var(--radius-sm)] bg-umbra-2 px-2.5 py-1.5 hairline">
						{editing === p.id ? (
							<input autoFocus defaultValue={p.name} maxLength={32} aria-label={`New name for ${p.name}`} onBlur={(e) => (renameProfile(p.id, e.target.value), setEditing(null), refresh())} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} className="h-7 min-w-0 flex-1 rounded-[var(--radius-xs)] bg-penumbra px-2 text-[length:calc(12.5px*var(--text,1))] outline-none" />
						) : (
							<span className="min-w-0 flex-1 truncate text-[length:calc(12.5px*var(--text,1))] text-corona">{p.name}</span>
						)}
						{p.id === ACTIVE_PROFILE ? (
							<span className="flex items-center gap-1 text-[length:calc(11.5px*var(--text,1))] text-mute">
								<Check size={12} /> In use
							</span>
						) : (
							<button className={btn} onClick={() => switchProfile(p.id)}>
								Switch
							</button>
						)}
						<button className={btn} onClick={() => setEditing(p.id)} aria-label={`Rename ${p.name}`}>
							Rename
						</button>
						{p.id !== "main" && p.id !== ACTIVE_PROFILE && (
							<button
								className={`${btn} text-danger`}
								aria-label={`Delete ${p.name}`}
								onClick={() => {
									if (!confirm(`Delete the profile ${p.name} and its settings, tabs, history, bookmarks and widgets? This can't be undone.`)) return;
									deleteProfile(p.id);
									refresh();
									toast(`Deleted ${p.name}`);
								}}
							>
								<Trash2 size={13} />
							</button>
						)}
					</li>
				))}
			</ul>
			<form
				className="flex gap-1.5"
				onSubmit={(e) => {
					e.preventDefault();
					try {
						const p = createProfile(name);
						setName("");
						switchProfile(p.id);
					} catch (err) {
						toast((err as Error).message, { kind: "error" });
					}
				}}
			>
				<input value={name} onChange={(e) => setName(e.target.value)} maxLength={32} placeholder="New profile name" aria-label="New profile name" className="h-8 min-w-0 flex-1 rounded-[var(--radius-sm)] bg-umbra-2 px-2.5 text-[length:calc(12.5px*var(--text,1))] outline-none hairline focus:bg-penumbra" />
				<button type="submit" className={btn}>
					Create and switch
				</button>
			</form>
		</div>
	);
}

function BackupList() {
	const [list] = useState(() => listBackups());
	if (!list.length) return <span className="text-[length:calc(12px*var(--text,1))] text-mute">No backups yet</span>;
	return (
		<Select
			label="Restore a backup"
			value={"" as string}
			onChange={(v) => {
				if (!v || !confirm("Replace your current settings, shortcuts and bookmarks with this backup?")) return;
				restoreBackup(v);
				toast("Backup restored", { kind: "success" });
			}}
			options={[{ value: "", label: "Choose…" }, ...list.map((b) => ({ value: b.key, label: new Date(b.at).toLocaleString() }))]}
		/>
	);
}

export function SettingsPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
	const section = useStore((s) => s.settingsSection);
	const setUI = useStore((s) => s.setUI);
	const settings = useStore((s) => s.settings);
	const resetSettings = useStore((s) => s.resetSettings);
	const [q, setQ] = useState("");
	const rows = useRows();
	const lq = q.trim().toLowerCase();
	const visible = lq ? rows.filter((r) => (r.label + " " + (r.desc || "") + " " + (r.keys || "") + " " + r.section).toLowerCase().includes(lq)) : rows.filter((r) => r.section === section);
	const changed = (keys?: (keyof S)[]) => !!keys && keys.some((k) => JSON.stringify(settings[k]) !== JSON.stringify(DEFAULT_SETTINGS[k]));

	return (
		<Sheet open={open} onClose={onClose} title="Settings" icon={SettingsIcon} width={920}>
			<div className="flex h-full min-h-0 flex-col sm:flex-row">
				<nav className="flex shrink-0 gap-0.5 overflow-x-auto border-b border-line p-2 sm:w-52 sm:flex-col sm:border-b-0 sm:border-r" aria-label="Settings sections">
					<label className="mb-2 hidden h-8 items-center gap-2 rounded-[var(--radius-sm)] bg-umbra-2 px-2.5 hairline focus-within:bg-penumbra sm:flex">
						<Search size={13} className="text-mute" />
						<input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search settings" aria-label="Search settings" className="w-full bg-transparent text-[length:calc(12.5px*var(--text,1))] outline-none placeholder:text-mute" />
					</label>
					{SECTIONS.map((s) => (
						<button
							key={s.id}
							onClick={() => (setUI({ settingsSection: s.id }), setQ(""))}
							aria-current={!lq && section === s.id}
							className={`relative flex h-8 shrink-0 items-center gap-2.5 rounded-[var(--radius-sm)] px-2.5 text-[length:calc(12.5px*var(--text,1))] ${!lq && section === s.id ? "text-corona" : "text-silver hover:text-corona"}`}
						>
							{!lq && section === s.id && <motion.span layoutId="settings-nav" transition={{ type: "spring", stiffness: 500, damping: 40 }} className="absolute inset-0 rounded-[var(--radius-sm)] bg-penumbra" />}
							<s.icon size={14} strokeWidth={1.75} className="relative" />
							<span className="relative">{s.label}</span>
						</button>
					))}
				</nav>
				<div className="min-h-0 flex-1 overflow-y-auto">
					<label className="flex h-10 items-center gap-2 border-b border-line px-4 sm:hidden">
						<Search size={13} className="text-mute" />
						<input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search settings" aria-label="Search settings" className="w-full bg-transparent text-[length:calc(13px*var(--text,1))] outline-none" />
					</label>
					<AnimatePresence mode="wait">
						<motion.div key={lq ? "search" : section} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0, transition: { duration: 0.2, ease: [0.16, 1, 0.3, 1] } }} exit={{ opacity: 0, x: -6, transition: { duration: 0.1 } }} className="p-4 sm:p-6">
							{visible.length === 0 && <p className="py-10 text-center text-[length:calc(13px*var(--text,1))] text-mute">No settings match “{q}”.</p>}
							{visible.map((r) =>
								r.id === "preview" ? (
									<Preview key="preview" />
								) : (
									<div key={r.id} className="flex flex-col gap-2 border-b border-line/70 py-3.5 last:border-0 sm:flex-row sm:items-center sm:gap-6">
										<div className="min-w-0 flex-1">
											<div className="flex items-center gap-2 text-[length:calc(13px*var(--text,1))]">
												{r.label}
												{lq && <span className="text-[length:calc(11px*var(--text,1))] text-mute">{SECTIONS.find((s) => s.id === r.section)?.label}</span>}
											</div>
											{r.desc && <p className="mt-0.5 max-w-[56ch] text-[length:calc(12px*var(--text,1))] leading-relaxed text-mute">{r.desc}</p>}
										</div>
										<div className="flex shrink-0 items-center gap-2">
											{r.control}
											{changed(r.reset) && (
												<button aria-label={`Reset ${r.label}`} title="Reset to default" onClick={() => resetSettings(r.reset)} className="grid size-7 place-items-center rounded text-mute hover:bg-umbra-2 hover:text-corona">
													<RotateCcw size={12} />
												</button>
											)}
										</div>
									</div>
								),
							)}
						</motion.div>
					</AnimatePresence>
				</div>
			</div>
		</Sheet>
	);
}

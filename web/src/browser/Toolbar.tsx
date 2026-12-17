// Browser chrome: the tab bar (always), the address row (only on websites), bookmarks bar and find bar.
// The address row slides away on the home page, as in the 2.0 design: home is just tabs and search.
import { DownloadsButton } from "../panels/Downloads";
import { AnimatePresence, motion } from "motion/react";
import {
	ArrowLeft,
	ArrowRight,
	RotateCw,
	X,
	House,
	Star,
	EllipsisVertical,
	EyeOff,
	Settings,
	History,
	Bookmark,
	LayoutGrid,
	Maximize2,
	Minimize2,
	Copy,
	ExternalLink,
	Plus,
	PanelLeft,
	CircleHelp,
	Search,
	ChevronUp,
	ChevronDown,
	Command,
	Download,
	Folder,
	ShieldCheck,
	TriangleAlert,
	Ban,
	Columns2,
	PictureInPicture2,
	Calculator,
	BookOpen,
	Palette,
	Orbit,
	Shield,
	Camera,
	Sparkles,
	Server,
	Rows3,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useStore } from "../state/store";
import { HOME, displayUrl, hostOf } from "../lib/url";
import { IconButton, openMenu, Tooltip } from "../components/ui/primitives";
import { SiteIcon } from "../components/ui/SiteIcon";
import { Omnibox, type OmniboxHandle } from "./Omnibox";
import { bookmarkActive, copyUrl, goBack, goForward, goHome, openExternally, reload, stop, toggleFullscreen, openUrl, toggleSplit, pictureInPicture, pageZoom, screenshot } from "./actions";
import { findInFrame } from "./frames";
import { compatOf, siteForUrl } from "../lib/sites";
import { TabStrip } from "./Tabs";
import { Logo } from "../components/ui/Logo";
import { WorkspaceSwitcher } from "./Workspaces";
import { spring } from "../lib/motion";

function CompatBadge({ url }: { url: string }) {
	const site = siteForUrl(url);
	if (!site) return null;
	const c = compatOf(site.id);
	if (c.status === "untested") return null;
	const map = {
		works: { I: ShieldCheck, cls: "text-ok", text: `${site.name} loaded in Shirasaya's compatibility test${c.testedAt ? ` (${c.testedAt})` : ""}. ${c.note || ""}` },
		partial: { I: TriangleAlert, cls: "text-warn", text: `${site.name}: ${c.note || "some features may not work"}` },
		blocked: { I: Ban, cls: "text-danger", text: `${site.name}: ${c.note || "does not work through the proxy"}` },
	} as const;
	const m = map[c.status];
	return (
		<Tooltip label={m.text}>
			<span className={`grid size-6 place-items-center ${m.cls}`} tabIndex={0} aria-label={m.text}>
				<m.I size={13} strokeWidth={1.75} />
			</span>
		</Tooltip>
	);
}

export function mainMenu(e: { currentTarget: EventTarget | null; clientX?: number }, align: "left" | "right" = "right") {
	const s = useStore.getState();
	const t = s.tabs.find((x) => x.id === s.activeId)!;
	const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
	const site = t.url !== HOME;
	openMenu({ clientX: align === "left" ? r.left : r.right - 240, clientY: r.bottom + 6 }, [
		{ label: "New tab", icon: Plus, hint: "Alt+T", onSelect: () => s.newTab() },
		{ label: "New private tab", icon: EyeOff, hint: "Alt+Shift+P", onSelect: () => s.newTab(HOME, { private: true }) },
		{ label: "Workspaces", icon: Rows3, onSelect: () => s.setUI({ panel: "workspaces" }) },
		{ divider: true },
		{ label: "History", icon: History, hint: "Alt+Y", onSelect: () => s.setUI({ panel: "history" }) },
		{ label: "Bookmarks", icon: Bookmark, hint: "Alt+B", onSelect: () => s.setUI({ panel: "bookmarks" }) },
		{ label: "Website directory", icon: LayoutGrid, onSelect: () => s.setUI({ panel: "directory" }) },
		{ label: "Downloads", icon: Download, onSelect: () => s.setUI({ panel: "downloads" }) },
		{ label: "Command palette", icon: Command, hint: "Ctrl+K", onSelect: () => s.setUI({ paletteOpen: true }) },
		{ divider: true },
		{ label: "Find in page", icon: Search, hint: "Alt+F", disabled: !site, onSelect: () => s.setUI({ findOpen: true }) },
		{ label: "Reading mode", icon: BookOpen, hint: "Alt+Shift+R", disabled: !site, onSelect: () => s.setUI({ reader: true }) },
		{ label: s.split ? "Close split view" : "Split view", icon: Columns2, hint: "Alt+Shift+S", onSelect: toggleSplit },
		{ label: "Picture-in-picture", icon: PictureInPicture2, disabled: !site, onSelect: () => void pictureInPicture() },
		{ label: "Take a screenshot", icon: Camera, disabled: !site, onSelect: () => void screenshot() },
		{ label: "Copy link", icon: Copy, disabled: !site, onSelect: () => copyUrl() },
		{ label: "Open site directly", icon: ExternalLink, disabled: !site, onSelect: () => openExternally() },
		{ label: "Save tabs as a snapshot", icon: Camera, onSelect: () => s.saveSnapshot(new Date().toLocaleString()) },
		{ divider: true },
		{ label: s.settings.verticalTabs ? "Horizontal tabs" : "Vertical tabs", icon: PanelLeft, onSelect: () => s.setSettings({ verticalTabs: !s.settings.verticalTabs }) },
		{ label: s.settings.compactMode ? "Standard layout" : "Compact layout", icon: Minimize2, onSelect: () => s.setSettings({ compactMode: !s.settings.compactMode }) },
		{ label: s.toolbarHidden ? "Show toolbar" : "Floating toolbar (hide until hovered)", icon: Maximize2, onSelect: () => s.setUI({ toolbarHidden: !s.toolbarHidden }) },
		{ divider: true },
		{ label: "Shirasaya AI", icon: Sparkles, onSelect: () => s.setUI({ panel: "ai" }) },
		{ label: "Singularity Studio", icon: Orbit, onSelect: () => s.setUI({ panel: "studio" }) },
		{ label: "Workshop", icon: Palette, onSelect: () => s.setUI({ panel: "wallpapers" }) },
		{ label: "Tools", icon: Calculator, onSelect: () => s.setUI({ panel: "tools" }) },
		{ label: "Privacy and security", icon: Shield, onSelect: () => s.setUI({ panel: "privacy" }) },
		{ label: "Connection Center", icon: Server, onSelect: () => s.setUI({ panel: "server" }) },
		{ label: "What's new", icon: Sparkles, onSelect: () => s.setUI({ panel: "whatsnew" }) },
		{ label: "Help", icon: CircleHelp, onSelect: () => s.setUI({ panel: "help" }) },
		{ label: "Settings", icon: Settings, hint: "Alt+,", onSelect: () => s.setUI({ panel: "settings" }) },
	]);
}

/** The tab row: mark, workspace, tabs, then library and settings on the right. */
export function TabBar() {
	const vertical = useStore((s) => s.settings.verticalTabs);
	const compact = useStore((s) => s.settings.compactMode);
	const fullscreen = useStore((s) => s.fullscreen);
	const setUI = useStore((s) => s.setUI);
	return (
		<div className={`flex items-center gap-1 pl-2.5 pr-2 ${compact ? "h-10" : "h-[54px]"}`}>
			<motion.button
				onClick={(e) => mainMenu(e, "left")}
				aria-label="Shirasaya menu"
				whileHover={{ rotate: -14, scale: 1.06 }}
				whileTap={{ scale: 0.9, rotate: 0 }}
				transition={spring.bouncy}
				className="grid size-9 shrink-0 place-items-center rounded-[calc(10px*var(--corner,1))] hover:bg-umbra-2"
			>
				<Logo size={compact ? 22 : 26} />
			</motion.button>
			<span className="mx-2 h-5 w-px shrink-0 bg-line" aria-hidden="true" />
			<WorkspaceSwitcher />
			{!vertical ? <TabStrip /> : <div className="flex-1" />}
			<div className="ml-2 flex shrink-0 items-center gap-0.5">
				<DownloadsButton onClick={() => setUI({ panel: "downloads" })} />
				<IconButton icon={Sparkles} label="Shirasaya AI" hint="Alt+I" onClick={() => setUI({ panel: useStore.getState().panel === "ai" ? null : "ai" })} magnetic />
				<IconButton icon={Bookmark} label="Bookmarks" hint="Alt+B" onClick={() => setUI({ panel: "bookmarks" })} magnetic />
				<IconButton icon={History} label="History" hint="Alt+Y" onClick={() => setUI({ panel: "history" })} magnetic />
				<IconButton icon={fullscreen ? Minimize2 : Maximize2} label={fullscreen ? "Exit fullscreen" : "Fullscreen"} hint="Alt+Enter" onClick={toggleFullscreen} magnetic className="hidden sm:grid" />
				<span className="mx-1.5 h-5 w-px bg-line" aria-hidden="true" />
				<IconButton icon={Settings} label="Settings" hint="Alt+," onClick={() => setUI({ panel: "settings" })} magnetic className="[&_svg]:transition-transform [&_svg]:duration-500 hover:[&_svg]:rotate-90" />
			</div>
		</div>
	);
}

function ZoomBadge({ url }: { url: string }) {
	const z = useStore((s) => s.siteZoom[hostOf(url)]);
	if (!z || z === 1) return null;
	return (
		<motion.button initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={spring.bouncy} onClick={() => pageZoom(null)} className="h-6 shrink-0 rounded-[calc(6px*var(--corner,1))] bg-penumbra px-1.5 text-[length:calc(11px*var(--text,1))] tabular-nums text-silver hover:text-corona" aria-label={`Page zoom ${Math.round(z * 100)}%. Reset`}>
			{Math.round(z * 100)}%
		</motion.button>
	);
}

/** Navigation and address. Shown only when the active tab is a website. */
export function AddressBar() {
	const tab = useStore((s) => s.tabs.find((t) => t.id === s.activeId)!);
	const bookmarked = useStore((s) => s.bookmarks.some((b) => b.url === tab.url));
	const focusSeq = useStore((s) => s.focusAddressSeq);
	const split = useStore((s) => s.split);
	const reader = useStore((s) => s.reader);
	const compact = useStore((s) => s.settings.compactMode);
	const omni = useRef<OmniboxHandle>(null);
	useEffect(() => {
		if (focusSeq) omni.current?.focus();
	}, [focusSeq]);
	return (
		<div className={`relative flex items-center gap-0.5 px-2 ${compact ? "h-9" : "h-11"}`}>
			<IconButton icon={ArrowLeft} label="Back" onClick={goBack} magnetic />
			<IconButton icon={ArrowRight} label="Forward" onClick={goForward} magnetic />
			{tab.loading ? <IconButton icon={X} label="Stop loading" onClick={stop} magnetic /> : <IconButton icon={RotateCw} label="Reload" hint="Alt+R" onClick={reload} magnetic className="[&_svg]:transition-transform [&_svg]:duration-500 active:[&_svg]:-rotate-180" />}
			<IconButton icon={House} label="Home" hint="Alt+H" onClick={goHome} className="hidden sm:grid" magnetic />
			<div className="mx-1.5 flex min-w-0 flex-1 items-center gap-1">
				{tab.private && (
					<Tooltip label="Private tab: not saved to history, cookies discarded when closed">
						<span className="flex h-6 items-center gap-1 rounded-[calc(5px*var(--corner,1))] bg-private/12 px-1.5 text-[length:calc(11.5px*var(--text,1))] text-private" tabIndex={0}>
							<EyeOff size={12} /> <span className="hidden md:inline">Private</span>
						</span>
					</Tooltip>
				)}
				<CompatBadge url={tab.url} />
				<Omnibox ref={omni} value={tab.url} variant="toolbar" />
				<ZoomBadge url={tab.url} />
			</div>
			<IconButton icon={BookOpen} label={reader ? "Close reading mode" : "Reading mode"} hint="Alt+Shift+R" onClick={() => useStore.getState().setUI({ reader: !reader })} active={reader} className="hidden md:grid" />
			<IconButton icon={Columns2} label={split ? "Close split view" : "Split view"} hint="Alt+Shift+S" onClick={toggleSplit} active={!!split} className="hidden md:grid" />
			<IconButton icon={Star} label={bookmarked ? "Remove bookmark" : "Bookmark this page"} hint="Alt+D" onClick={bookmarkActive} active={bookmarked} className={bookmarked ? "text-dawn [&_svg]:fill-current" : ""} />
			<IconButton icon={EllipsisVertical} label="Menu" onClick={(e) => mainMenu(e)} />
			<AnimatePresence>{tab.loading && <motion.div key="lb" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.4 } }} className="loading-bar absolute bottom-0 left-0 right-0 h-px" />}</AnimatePresence>
		</div>
	);
}

/** Kept for callers that render the whole chrome at once. */
export function Toolbar() {
	const onSite = useStore((s) => s.tabs.find((t) => t.id === s.activeId)?.url !== HOME);
	return (
		<div className="relative">
			<TabBar />
			<AnimatePresence initial={false}>
				{onSite && (
					<motion.div key="addr" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={spring.layout} className="overflow-hidden border-t border-line/70">
						<AddressBar />
					</motion.div>
				)}
			</AnimatePresence>
		</div>
	);
}

export function BookmarksBar() {
	const all = useStore((s) => s.bookmarks);
	const bookmarks = all.filter((b) => b.folder === "Bookmarks bar");
	const other = all.filter((b) => b.folder !== "Bookmarks bar");
	const remove = useStore((s) => s.removeBookmark);
	if (!bookmarks.length && !other.length) return null;
	return (
		<div className="no-scrollbar flex h-8 items-center gap-0.5 overflow-x-auto px-2 text-[length:calc(12px*var(--text,1))]">
			{bookmarks.map((b) => (
				<button
					key={b.id}
					onClick={(e) => openUrl(b.url, { newTab: e.ctrlKey || e.metaKey })}
					onAuxClick={(e) => e.button === 1 && openUrl(b.url, { newTab: true })}
					onContextMenu={(e) =>
						openMenu(e, [
							{ label: "Open in new tab", icon: Plus, onSelect: () => openUrl(b.url, { newTab: true }) },
							{ label: "Open in private tab", icon: EyeOff, onSelect: () => openUrl(b.url, { private: true }) },
							{ label: "Remove", icon: X, danger: true, onSelect: () => remove(b.id) },
						])
					}
					className="flex h-6 max-w-[180px] shrink-0 items-center gap-1.5 rounded-[calc(5px*var(--corner,1))] px-2 text-silver hover:bg-umbra-2 hover:text-corona"
					title={b.url}
				>
					<SiteIcon icon={siteForUrl(b.url)?.icon} size={12} />
					<span className="truncate">{b.title || hostOf(b.url)}</span>
				</button>
			))}
			{other.length > 0 && (
				<button
					onClick={(e) => openMenu(e, other.slice(0, 30).map((b) => ({ label: b.title || displayUrl(b.url), onSelect: () => openUrl(b.url) })))}
					className="ml-auto flex h-6 shrink-0 items-center gap-1.5 rounded-[calc(5px*var(--corner,1))] px-2 text-silver hover:bg-umbra-2"
				>
					<Folder size={12} /> Other bookmarks
				</button>
			)}
		</div>
	);
}

export function FindBar() {
	const open = useStore((s) => s.findOpen);
	const activeId = useStore((s) => s.activeId);
	const setUI = useStore((s) => s.setUI);
	const [q, setQ] = useState("");
	const [result, setResult] = useState<boolean | null | undefined>(undefined);
	const run = (back = false) => q && setResult(findInFrame(activeId, q, back));
	return (
		<AnimatePresence>
			{open && (
				<motion.div
					initial={{ opacity: 0, y: -8 }}
					animate={{ opacity: 1, y: 0 }}
					exit={{ opacity: 0, y: -6 }}
					className="absolute right-3 top-2 z-30 flex items-center gap-1 rounded-[var(--radius-md)] border border-line bg-umbra-2 p-1 pl-3 shadow-xl"
				>
					<Search size={13} className="text-mute" />
					<input
						autoFocus
						value={q}
						onChange={(e) => {
							setQ(e.target.value);
							setResult(undefined);
						}}
						onKeyDown={(e) => {
							if (e.key === "Enter") run(e.shiftKey);
							if (e.key === "Escape") setUI({ findOpen: false });
						}}
						placeholder="Find in page"
						aria-label="Find in page"
						className="w-48 bg-transparent px-1 text-[length:calc(13px*var(--text,1))] outline-none placeholder:text-mute"
					/>
					<span className="w-24 text-[length:calc(11px*var(--text,1))] text-mute">{result === null ? "Not supported here" : result === false ? "No matches" : ""}</span>
					<IconButton icon={ChevronUp} label="Previous match" onClick={() => run(true)} />
					<IconButton icon={ChevronDown} label="Next match" onClick={() => run(false)} />
					<IconButton icon={X} label="Close find" onClick={() => setUI({ findOpen: false })} />
				</motion.div>
			)}
		</AnimatePresence>
	);
}

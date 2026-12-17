// Tab strip (horizontal) and tab sidebar (vertical), with drag-to-reorder, pins, groups and menus.
import { AnimatePresence, motion, Reorder } from "motion/react";
import { Copy, EyeOff, Layers, Pin, PinOff, Plus, Search, Volume2, VolumeX, X, XSquare, ArrowRightToLine, RotateCcw, Link2, FolderPlus, FolderMinus, PanelLeftClose, Moon, Rows3, Columns2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useStore, type Tab } from "../state/store";
import { HOME, displayUrl } from "../lib/url";
import { SiteIcon } from "../components/ui/SiteIcon";
import { IconButton, openMenu, type MenuItem } from "../components/ui/primitives";
import { spring } from "../lib/motion";
import { copyUrl, toggleMute } from "./actions";
import { hasAudio } from "./frames";
import { Logo } from "../components/ui/Logo";
import { siteForUrl } from "../lib/sites";

function tabMenu(t: Tab): MenuItem[] {
	const s = useStore.getState();
	const group = s.groups.find((g) => g.id === t.groupId);
	return [
		{ label: "New tab to the right", icon: Plus, onSelect: () => s.newTab(HOME, { after: t.id }) },
		{ label: "Duplicate", icon: Copy, onSelect: () => s.duplicateTab(t.id) },
		{ label: t.pinned ? "Unpin" : "Pin", icon: t.pinned ? PinOff : Pin, onSelect: () => s.togglePin(t.id) },
		{ label: t.muted ? "Unmute site" : "Mute site", icon: t.muted ? Volume2 : VolumeX, onSelect: () => toggleMute(t.id) },
		{ label: "Copy link", icon: Link2, disabled: t.url === HOME, onSelect: () => copyUrl(t.id) },
		{ label: "Open in split view", icon: Columns2, disabled: t.url === HOME || t.id === s.activeId, onSelect: () => s.setSplit({ a: s.activeId, b: t.id, ratio: 0.5 }) },
		...s.workspaces.filter((w) => w.id !== t.workspaceId).map((w) => ({ label: `Move to ${w.name}`, icon: Rows3, onSelect: () => s.moveTabToWorkspace(t.id, w.id) })),
		{ divider: true },
		group
			? { label: `Remove from ${group.name}`, icon: FolderMinus, onSelect: () => s.groupTab(t.id, null) }
			: { label: "Add to new group", icon: FolderPlus, onSelect: () => s.createGroup(`Group ${s.groups.length + 1}`, [t.id]) },
		...s.groups.filter((g) => g.id !== t.groupId).map((g) => ({ label: `Move to ${g.name}`, icon: Layers, onSelect: () => s.groupTab(t.id, g.id) })),
		{ divider: true },
		{ label: "Close", icon: X, hint: "Alt+W", onSelect: () => s.closeTab(t.id) },
		{ label: "Close other tabs", icon: XSquare, onSelect: () => s.closeOthers(t.id) },
		{ label: "Close tabs to the right", icon: ArrowRightToLine, onSelect: () => s.closeRight(t.id) },
		{ label: "Reopen closed tab", icon: RotateCcw, disabled: !s.closed.length, onSelect: () => s.reopenClosed() },
	];
}

function TabIcon({ t, size = 14 }: { t: Tab; size?: number }) {
	if (t.loading)
		return (
			<motion.span className="block rounded-full border-[1.5px] border-line border-t-silver" style={{ width: size, height: size }} animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 0.8, ease: "linear" }} />
		);
	if (t.url === HOME) return t.private ? <EyeOff size={size} strokeWidth={1.75} className="text-private" /> : <Logo size={size + 1} />;
	return <SiteIcon icon={siteForUrl(t.url)?.icon} favicon={t.favicon} size={size} />;
}

function useAudible(t: Tab) {
	const audible = useRef(false);
	// Polled lightly by the strip; cheap DOM query on same-origin frames.
	audible.current = t.url !== HOME && !t.suspended && hasAudio(t.id);
	return audible.current;
}

/** A hover card after a short dwell: title, address and state. No page thumbnail (that would mean screenshotting the site). */
function TabPreview({ t, anchor }: { t: Tab; anchor: DOMRect }) {
	return (
		<motion.div
			role="tooltip"
			initial={{ opacity: 0, y: -4, scale: 0.97 }}
			animate={{ opacity: 1, y: 0, scale: 1 }}
			exit={{ opacity: 0, transition: { duration: 0.1 } }}
			transition={spring.snappy}
			className="lg pointer-events-none fixed z-[80] w-[260px] rounded-[calc(12px*var(--corner,1))] border border-line bg-umbra-2/97 p-3 shadow-[0_20px_50px_-20px_rgba(0,0,0,0.95)] backdrop-blur-xl"
			style={{ left: Math.min(anchor.left, innerWidth - 270), top: anchor.bottom + 8 }}
		>
			<div className="flex items-center gap-2">
				<span className="grid size-5 place-items-center">
					<TabIcon t={t} size={15} />
				</span>
				<span className="line-clamp-2 flex-1 text-[length:calc(12.5px*var(--text,1))] font-medium text-corona">{t.title || "New tab"}</span>
			</div>
			{t.url !== HOME && <p className="mt-1.5 truncate font-mono text-[length:calc(11px*var(--text,1))] text-mute">{displayUrl(t.url)}</p>}
			{(t.private || t.suspended || t.muted) && (
				<div className="mt-2 flex flex-wrap gap-1.5 text-[length:calc(11px*var(--text,1))]">
					{t.private && <span className="flex items-center gap-1 rounded-full bg-private/12 px-2 py-0.5 text-private"><EyeOff size={10} /> Private</span>}
					{t.suspended && <span className="flex items-center gap-1 rounded-full bg-penumbra px-2 py-0.5 text-silver"><Moon size={10} /> Sleeping</span>}
					{t.muted && <span className="flex items-center gap-1 rounded-full bg-penumbra px-2 py-0.5 text-silver"><VolumeX size={10} /> Muted</span>}
				</div>
			)}
		</motion.div>
	);
}

function TabItem({ t, active, vertical, width }: { t: Tab; active: boolean; vertical: boolean; width: string }) {
	const activate = useStore((s) => s.activate);
	const close = useStore((s) => s.closeTab);
	const group = useStore((s) => s.groups.find((g) => g.id === t.groupId));
	const audible = useAudible(t);
	const compactPin = t.pinned && !vertical;
	const style = useStore((s) => s.settings.tabStyle);
	const [preview, setPreview] = useState<DOMRect | null>(null);
	const timer = useRef(0);
	const showPreview = (el: HTMLElement) => {
		clearTimeout(timer.current);
		timer.current = window.setTimeout(() => setPreview(el.getBoundingClientRect()), 650);
	};
	const hidePreview = () => {
		clearTimeout(timer.current);
		setPreview(null);
	};
	useEffect(() => () => clearTimeout(timer.current), []);
	const pill = style === "pill";
	return (
		<Reorder.Item
			value={t.id}
			id={t.id}
			layout="position"
			transition={spring.layout}
			initial={{ opacity: 0, [vertical ? "x" : "y"]: 6 }}
			animate={{ opacity: 1, x: 0, y: 0 }}
			exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.12 } }}
			whileDrag={{ scale: 1.03, zIndex: 5, boxShadow: "0 10px 30px -10px rgba(0,0,0,0.9)" }}
			onPointerDown={(e) => {
				hidePreview();
				if (e.button === 0) activate(t.id);
			}}
			onPointerEnter={(e) => !vertical && e.pointerType === "mouse" && showPreview(e.currentTarget)}
			onPointerLeave={hidePreview}
			onAuxClick={(e) => e.button === 1 && close(t.id)}
			onContextMenu={(e) => openMenu(e, tabMenu(t))}
			role="tab"
			aria-selected={active}
			tabIndex={0}
			onKeyDown={(e) => {
				if (e.key === "Enter" || e.key === " ") activate(t.id);
				if (e.key === "Delete") close(t.id);
			}}
			title={vertical ? t.title : undefined}
			className={`group relative flex shrink-0 cursor-default select-none items-center gap-2 text-[length:calc(12.5px*var(--text,1))] transition-[background-color,color,box-shadow] duration-200 ${
				vertical ? "h-8 w-full rounded-[var(--radius-sm)] px-2.5" : compactPin ? "h-[34px] w-10 justify-center rounded-[calc(10px*var(--corner,1))]" : `h-[34px] rounded-[calc(10px*var(--corner,1))] px-3`
			} ${
				active
					? pill
						? "bg-umbra-2 text-corona shadow-[inset_0_0_0_1px_var(--color-line),0_6px_18px_-10px_rgba(0,0,0,0.9)]"
						: style === "line"
							? "text-corona"
							: "bg-penumbra/60 text-corona"
					: "text-silver hover:bg-umbra-2/70 hover:text-corona"
			}`}
			style={!vertical && !compactPin ? { width, minWidth: 72 } : undefined}
		>
			{group && <span className="absolute left-1.5 right-1.5 top-0 h-[2px] rounded-full" style={{ background: group.color, opacity: 0.85 }} />}
			{t.private && !compactPin && t.url !== HOME && <EyeOff size={12} className="shrink-0 text-private" aria-label="Private" />}
			<span className="grid size-4 shrink-0 place-items-center">
				<TabIcon t={t} />
			</span>
			{!compactPin && <span className={`min-w-0 flex-1 truncate ${t.suspended ? "opacity-55" : ""}`}>{t.title || "New tab"}</span>}
			{!compactPin && (audible || t.muted) && (
				<button
					aria-label={t.muted ? "Unmute tab" : "Mute tab"}
					onPointerDown={(e) => e.stopPropagation()}
					onClick={() => toggleMute(t.id)}
					className="grid size-5 shrink-0 place-items-center rounded text-mute hover:text-corona"
				>
					{t.muted ? <VolumeX size={12} /> : <Volume2 size={12} />}
				</button>
			)}
			{!t.pinned && (
				<button
					aria-label={`Close ${t.title}`}
					onPointerDown={(e) => e.stopPropagation()}
					onClick={() => close(t.id)}
					className={`grid size-5 shrink-0 place-items-center rounded-[calc(4px*var(--corner,1))] text-mute transition-opacity hover:bg-line hover:text-corona ${active ? "opacity-100" : "opacity-0 group-hover:opacity-100 focus:opacity-100"} [@media(hover:none)]:opacity-100`}
				>
					<X size={12} strokeWidth={2} />
				</button>
			)}
			<AnimatePresence>{preview && <TabPreview t={t} anchor={preview} />}</AnimatePresence>
			{active && (vertical || style === "line") && (
				<motion.span
					layoutId={vertical ? "tab-active-v" : "tab-active"}
					transition={spring.layout}
					className={`equinox-line absolute ${vertical ? "bottom-1.5 left-0 top-1.5 w-[2px]" : "bottom-[-4px] left-2 right-2 h-[1.5px]"} rounded-full`}
				/>
			)}
		</Reorder.Item>
	);
}

function useVisibleTabs() {
	const all = useStore((s) => s.tabs);
	const ws = useStore((s) => s.activeWorkspace);
	const tabs = all.filter((t) => t.workspaceId === ws);
	const groups = useStore((s) => s.groups);
	const activeId = useStore((s) => s.activeId);
	const collapsed = new Set(groups.filter((g) => g.collapsed).map((g) => g.id));
	return tabs.filter((t) => !t.groupId || !collapsed.has(t.groupId) || t.id === activeId);
}

function GroupChips({ vertical }: { vertical: boolean }) {
	const groups = useStore((s) => s.groups);
	const update = useStore((s) => s.updateGroup);
	const remove = useStore((s) => s.removeGroup);
	const count = useStore((s) => s.tabs);
	if (!groups.length) return null;
	return (
		<div className={`flex shrink-0 gap-1 ${vertical ? "flex-wrap px-2 pb-1" : "items-center pr-1"}`}>
			{groups.map((g) => {
				const n = count.filter((t) => t.groupId === g.id).length;
				if (!n) return null;
				return (
					<button
						key={g.id}
						onClick={() => update(g.id, { collapsed: !g.collapsed })}
						onContextMenu={(e) =>
							openMenu(e, [
								{ label: g.collapsed ? "Expand group" : "Collapse group", icon: Layers, onSelect: () => update(g.id, { collapsed: !g.collapsed }) },
								{
									label: "Rename group",
									icon: FolderPlus,
									onSelect: () => {
										const name = prompt("Group name", g.name);
										if (name) update(g.id, { name: name.slice(0, 40) });
									},
								},
								{ label: "Ungroup", icon: FolderMinus, onSelect: () => remove(g.id) },
							])
						}
						className="flex h-6 items-center gap-1.5 rounded-[calc(5px*var(--corner,1))] px-2 text-[length:calc(11.5px*var(--text,1))] text-silver hover:bg-umbra-2"
						aria-label={`${g.name}, ${n} tabs, ${g.collapsed ? "collapsed" : "expanded"}`}
					>
						<span className="size-2 rounded-full" style={{ background: g.color }} />
						{g.name}
						{g.collapsed && <span className="text-mute">{n}</span>}
					</button>
				);
			})}
		</div>
	);
}

export function TabStrip() {
	const visible = useVisibleTabs();
	const activeId = useStore((s) => s.activeId);
	const reorder = useStore((s) => s.reorderTabs);
	const newTab = useStore((s) => s.newTab);
	const setUI = useStore((s) => s.setUI);
	const tabWidth = useStore((s) => s.settings.tabWidth);
	const scroller = useRef<HTMLDivElement>(null);
	const width = tabWidth === "compact" ? "150px" : tabWidth === "wide" ? "240px" : "200px";

	// Keep the active tab in view when the strip overflows.
	useEffect(() => {
		scroller.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
	}, [activeId]);

	return (
		<div className="flex h-11 min-w-0 flex-1 items-center gap-1">
			<GroupChips vertical={false} />
			<div
				ref={scroller}
				className="no-scrollbar flex min-w-0 flex-1 items-center overflow-x-auto"
				onWheel={(e) => {
					if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) scroller.current!.scrollLeft += e.deltaY;
				}}
				onDoubleClick={(e) => e.target === e.currentTarget && newTab()}
			>
				<Reorder.Group as="div" axis="x" values={visible.map((t) => t.id)} onReorder={reorder} role="tablist" aria-label="Tabs" className="flex items-center gap-1 py-1.5">
					<AnimatePresence initial={false}>
						{visible.map((t) => (
							<TabItem key={t.id} t={t} active={t.id === activeId} vertical={false} width={width} />
						))}
					</AnimatePresence>
				</Reorder.Group>
				<IconButton icon={Plus} label="New tab" hint="Alt+T" onClick={() => newTab()} className="ml-1 [&_svg]:transition-transform [&_svg]:duration-300 hover:[&_svg]:rotate-90" />
			</div>
			{visible.length > 6 && <IconButton icon={Search} label="Search tabs" onClick={() => setUI({ paletteOpen: true })} />}
		</div>
	);
}

export function TabSidebar() {
	const visible = useVisibleTabs();
	const activeId = useStore((s) => s.activeId);
	const reorder = useStore((s) => s.reorderTabs);
	const newTab = useStore((s) => s.newTab);
	const setSettings = useStore((s) => s.setSettings);
	const pinned = visible.filter((t) => t.pinned);
	const rest = visible.filter((t) => !t.pinned);
	return (
		<motion.aside
			initial={{ width: 0, opacity: 0 }}
			animate={{ width: 232, opacity: 1 }}
			exit={{ width: 0, opacity: 0 }}
			transition={spring.soft}
			className="flex h-full shrink-0 flex-col overflow-hidden border-r border-line bg-umbra"
			aria-label="Tabs"
		>
			<div className="flex h-10 items-center gap-1 px-2">
				<Logo size={18} className="ml-1" />
				<span className="ml-1.5 flex-1 text-[length:calc(12.5px*var(--text,1))] font-medium tracking-[0.18em] text-silver">SHIRASAYA</span>
				<IconButton icon={PanelLeftClose} label="Horizontal tabs" onClick={() => setSettings({ verticalTabs: false })} />
			</div>
			{pinned.length > 0 && (
				<div className="grid grid-cols-4 gap-1 px-2 pb-2">
					{pinned.map((t) => (
						<button
							key={t.id}
							title={t.title}
							onClick={() => useStore.getState().activate(t.id)}
							onContextMenu={(e) => openMenu(e, tabMenu(t))}
							className={`grid h-9 place-items-center rounded-[var(--radius-sm)] ${t.id === activeId ? "bg-penumbra" : "bg-umbra-2 hover:bg-penumbra"}`}
						>
							<TabIcon t={t} size={15} />
						</button>
					))}
				</div>
			)}
			<GroupChips vertical />
			<div className="min-h-0 flex-1 overflow-y-auto px-2">
				<Reorder.Group as="div" axis="y" values={rest.map((t) => t.id)} onReorder={(ids) => reorder([...pinned.map((t) => t.id), ...ids])} role="tablist" aria-orientation="vertical" className="flex flex-col gap-0.5">
					<AnimatePresence initial={false}>
						{rest.map((t) => (
							<TabItem key={t.id} t={t} active={t.id === activeId} vertical width="100%" />
						))}
					</AnimatePresence>
				</Reorder.Group>
				<button onClick={() => newTab()} className="mt-1 flex h-8 w-full items-center gap-2 rounded-[var(--radius-sm)] px-2.5 text-[length:calc(12.5px*var(--text,1))] text-mute hover:bg-umbra-2 hover:text-corona">
					<Plus size={14} /> New tab
				</button>
			</div>
		</motion.aside>
	);
}

// Orbital Dock: quick access along the bottom edge. Icons swell as the cursor nears them, like a
// lens passing over. Constellations are named sets of sites (your folders) plus Popular, Recent and
// Most visited; the dock shows one at a time.
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform, type MotionValue } from "motion/react";
import { withUndo } from "../lib/undo";
import { useMemo, useRef, useState } from "react";
import { Plus, Pencil, Trash2, EyeOff, ArrowLeft, ArrowRight, FolderInput, FolderOutput, Sparkle } from "lucide-react";
import { useStore, type Shortcut } from "../state/store";
import { SiteIcon } from "../components/ui/SiteIcon";
import { openMenu, type MenuItem } from "../components/ui/primitives";
import { openUrl } from "../browser/actions";
import { POPULAR, SITES, compatOf, siteForUrl } from "../lib/sites";
import { hostOf } from "../lib/url";
import { toast } from "../components/ui/toast";
import { ShortcutEditor } from "./ShortcutEditor";

type Item = { key: string; title: string; url: string; icon?: string; favicon?: string; shortcut?: Shortcut };
const BASE = 46;
const PEAK = 74;
const REACH = 170;

function DockIcon({ it, mouseX, menu }: { it: Item; mouseX: MotionValue<number>; menu?: MenuItem[] }) {
	const ref = useRef<HTMLAnchorElement>(null);
	const dist = useTransform(mouseX, (x) => {
		const r = ref.current?.getBoundingClientRect();
		return r ? x - (r.left + r.width / 2) : Infinity;
	});
	const target = useTransform(dist, [-REACH, 0, REACH], [BASE, PEAK, BASE], { clamp: true });
	const size = useSpring(target, { stiffness: 380, damping: 26, mass: 0.4 });
	const iconSize = useTransform(size, (s) => Math.round(s * 0.46));
	const site = siteForUrl(it.url);
	const c = site ? compatOf(site.id).status : "untested";
	return (
		<li className="group relative flex list-none items-end">
			<motion.a
				ref={ref}
				href={it.url}
				aria-label={it.title}
				onClick={(e) => {
					e.preventDefault();
					openUrl(it.url, { newTab: e.ctrlKey || e.metaKey });
				}}
				onContextMenu={menu ? (e) => (e.preventDefault(), openMenu(e, menu)) : undefined}
				style={{ width: size, height: size }}
				whileTap={{ scale: 0.88 }}
				className="lg relative grid place-items-center rounded-[28%] bg-[#0d0d10] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.07),0_10px_30px_-12px_rgba(0,0,0,0.9)] outline-none transition-colors hover:bg-[#141418] focus-visible:shadow-[inset_0_0_0_1.5px_var(--color-corona)]"
			>
				<motion.span style={{ width: iconSize, height: iconSize }} className="grid place-items-center">
					<SiteIcon icon={it.icon} favicon={it.favicon} size={34} className="size-full" />
				</motion.span>
				{(c === "partial" || c === "blocked") && <span className={`absolute right-[14%] top-[14%] size-1.5 rounded-full ${c === "partial" ? "bg-warn" : "bg-danger"}`} />}
			</motion.a>
			<span className="pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-corona px-2 py-0.5 text-[length:calc(11.5px*var(--text,1))] font-medium text-void opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100">
				{it.title}
			</span>
		</li>
	);
}

export function Dock({ showRecent }: { showRecent: boolean }) {
	const shortcuts = useStore((s) => s.shortcuts);
	const history = useStore((s) => s.history);
	const setShortcuts = useStore((s) => s.setShortcuts);
	const update = useStore((s) => s.updateShortcut);
	const remove = useStore((s) => s.removeShortcut);
	const addShortcut = useStore((s) => s.addShortcut);
	const [active, setActive] = useState("shortcuts");
	const [editing, setEditing] = useState<Shortcut | "new" | null>(null);
	const [newFolder, setNewFolder] = useState<string>();
	const mouseX = useMotionValue(Infinity);

	const pinned = shortcuts.filter((s) => s.pinned);
	const folders = [...new Set(pinned.filter((s) => s.folder).map((s) => s.folder!))];
	const sets = [
		{ id: "shortcuts", label: "Shortcuts" },
		...folders.map((f) => ({ id: `c:${f}`, label: f })),
		{ id: "popular", label: "Popular" },
		...(showRecent && history.length ? [{ id: "recent", label: "Recent" }, { id: "frequent", label: "Most visited" }] : []),
	];
	const current = sets.some((s) => s.id === active) ? active : "shortcuts";
	const folder = current.startsWith("c:") ? current.slice(2) : undefined;

	const items = useMemo<Item[]>(() => {
		const fromShortcut = (s: Shortcut): Item => ({ key: s.id, title: s.title, url: s.url, icon: s.icon || siteForUrl(s.url)?.icon, shortcut: s });
		if (current === "shortcuts") return [...pinned.filter((s) => !s.folder && s.favorite), ...pinned.filter((s) => !s.folder && !s.favorite)].map(fromShortcut);
		if (folder) return pinned.filter((s) => s.folder === folder).map(fromShortcut);
		if (current === "popular") return POPULAR.map((id) => SITES.find((s) => s.id === id)!).map((s) => ({ key: s.id, title: s.name, url: s.url, icon: s.icon }));
		const list = current === "recent" ? history.slice(0, 12) : [...history].filter((h) => h.visits > 1).sort((a, b) => b.visits - a.visits).slice(0, 12);
		return list.map((h) => ({ key: h.url, title: h.title || hostOf(h.url), url: h.url, icon: siteForUrl(h.url)?.icon, favicon: h.favicon }));
	}, [current, folder, pinned, history]);

	const move = (id: string, dir: -1 | 1) => {
		const i = shortcuts.findIndex((s) => s.id === id);
		const j = i + dir;
		if (j < 0 || j >= shortcuts.length) return;
		const next = [...shortcuts];
		[next[i], next[j]] = [next[j], next[i]];
		setShortcuts(next);
	};
	const menuFor = (it: Item): MenuItem[] => {
		const s = it.shortcut;
		if (!s)
			return [
				{ label: "Open in new tab", icon: Plus, onSelect: () => openUrl(it.url, { newTab: true }) },
				{
					label: "Add to shortcuts",
					icon: Sparkle,
					onSelect: () => (shortcuts.some((x) => x.url === it.url) ? toast(`${it.title} is already in your shortcuts`) : (addShortcut({ title: it.title, url: it.url, icon: it.icon }), toast(`Added ${it.title} to shortcuts`, { kind: "success" }))),
				},
			];
		return [
			{ label: "Open in new tab", icon: Plus, onSelect: () => openUrl(s.url, { newTab: true }) },
			{ label: "Open in private tab", icon: EyeOff, onSelect: () => openUrl(s.url, { private: true }) },
			{ divider: true },
			{ label: "Edit", icon: Pencil, onSelect: () => setEditing(s) },
			{
				label: "Move to constellation…",
				icon: FolderInput,
				onSelect: () => {
					const name = prompt("Constellation name", folders[0] || "Study");
					if (name?.trim()) update(s.id, { folder: name.trim().slice(0, 24) });
				},
			},
			...(s.folder ? [{ label: "Back to Shortcuts", icon: FolderOutput, onSelect: () => update(s.id, { folder: undefined }) }] : []),
			{ label: "Move left", icon: ArrowLeft, onSelect: () => move(s.id, -1) },
			{ label: "Move right", icon: ArrowRight, onSelect: () => move(s.id, 1) },
			{ divider: true },
			{ label: "Remove", icon: Trash2, danger: true, onSelect: () => withUndo(["shortcuts"], () => remove(s.id), `Removed ${s.title}`) },
		];
	};
	const editable = current === "shortcuts" || !!folder;

	return (
		<div className="flex flex-col items-center gap-3">
			<nav aria-label="Constellations" className="lg lg-dense flex max-w-[92vw] items-center gap-4 overflow-x-auto overflow-y-hidden rounded-full px-4 pb-1.5 pt-1 text-[length:calc(12px*var(--text,1))] [scrollbar-width:none]">
				{sets.map((s) => (
					<button key={s.id} aria-pressed={current === s.id} onClick={() => setActive(s.id)} className={`relative shrink-0 py-1 transition-colors ${current === s.id ? "text-corona" : "text-mute hover:text-silver"}`}>
						{s.label}
						{current === s.id && <motion.span layoutId="constellation-mark" className="absolute -bottom-0.5 left-1/2 size-1 -translate-x-1/2 rounded-full bg-corona shadow-[0_0_8px_2px_rgba(255,255,255,0.6)]" />}
					</button>
				))}
				<button
					onClick={() => {
						const name = prompt("Name the new constellation", "Study")?.trim();
						if (!name) return;
						setNewFolder(name.slice(0, 24));
						setEditing("new");
					}}
					className="shrink-0 py-1 text-mute transition-colors hover:text-silver"
					aria-label="New constellation"
					title="New constellation"
				>
					<Plus size={13} />
				</button>
			</nav>
			<AnimatePresence mode="wait" initial={false}>
				<motion.ul
					key={current}
					aria-label={`${sets.find((s) => s.id === current)?.label} sites`}
					initial={{ opacity: 0, y: 14 }}
					animate={{ opacity: 1, y: 0, transition: { type: "spring", stiffness: 260, damping: 26 } }}
					exit={{ opacity: 0, y: 10, transition: { duration: 0.14 } }}
					onPointerMove={(e) => e.pointerType === "mouse" && mouseX.set(e.clientX)}
					onPointerLeave={() => mouseX.set(Infinity)}
					className="flex max-w-[94vw] flex-wrap items-end justify-center gap-2.5 px-3 pb-2 md:h-[86px] md:max-w-none md:flex-nowrap"
				>
					{items.length === 0 && !editable && <li className="list-none self-center text-[length:calc(12.5px*var(--text,1))] text-mute">Sites you visit more than once show up here.</li>}
					{items.map((it) => (
						<DockIcon key={it.key} it={it} mouseX={mouseX} menu={menuFor(it)} />
					))}
					{editable && (
						<li className="flex list-none items-end">
							<button onClick={() => setEditing("new")} aria-label="Add a site" className="grid size-[46px] place-items-center rounded-[28%] text-mute shadow-[inset_0_0_0_1px_rgba(255,255,255,0.09)] transition-colors hover:text-corona hover:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.3)]">
								<Plus size={18} strokeWidth={1.5} />
							</button>
						</li>
					)}
				</motion.ul>
			</AnimatePresence>
			<ShortcutEditor
				value={editing}
				folder={newFolder ?? folder}
				onClose={() => {
					if (newFolder && useStore.getState().shortcuts.some((s) => s.folder === newFolder)) setActive(`c:${newFolder}`);
					setNewFolder(undefined);
					setEditing(null);
				}}
			/>
		</div>
	);
}

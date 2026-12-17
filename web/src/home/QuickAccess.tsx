// Quick access shortcuts: drag to rearrange, folders, favorites, pin/unpin, custom names and icons.
import { AnimatePresence, motion, useSpring } from "motion/react";
import { withUndo } from "../lib/undo";
import { Plus, Pencil, Trash2, Star, StarOff, FolderInput, FolderOutput, ArrowLeft, ArrowRight, EyeOff, PinOff, Folder } from "lucide-react";
import { useState } from "react";
import { useStore, type Shortcut } from "../state/store";
import { SiteIcon } from "../components/ui/SiteIcon";
import { openMenu, type MenuItem } from "../components/ui/primitives";
import { spring, stagger, tileIn } from "../lib/motion";
import { openUrl } from "../browser/actions";
import { compatOf, siteForUrl } from "../lib/sites";
import { ShortcutEditor } from "./ShortcutEditor";

function compatDot(url: string) {
	const s = siteForUrl(url);
	if (!s) return null;
	const c = compatOf(s.id).status;
	if (c === "untested" || c === "works") return null;
	return <span className={`absolute right-1.5 top-1.5 size-1.5 rounded-full ${c === "partial" ? "bg-warn" : "bg-danger"}`} title={c === "partial" ? "Partially works" : "Doesn't work through the proxy"} />;
}

function Tile({ s, style, onDragStart, onDragEnter, onDragEnd, dragging, menu }: { s: Shortcut; style: "tiles" | "minimal"; onDragStart: () => void; onDragEnter: () => void; onDragEnd: () => void; dragging: boolean; menu: MenuItem[] }) {
	const rx = useSpring(0, { stiffness: 260, damping: 20 });
	const ry = useSpring(0, { stiffness: 260, damping: 20 });
	const tilt = (e: React.PointerEvent<HTMLElement>) => {
		if (e.pointerType !== "mouse" || document.documentElement.dataset.hover !== "full") return;
		const r = e.currentTarget.getBoundingClientRect();
		ry.set(((e.clientX - r.left) / r.width - 0.5) * 18);
		rx.set(-((e.clientY - r.top) / r.height - 0.5) * 18);
	};
	return (
		<motion.li layout variants={tileIn} transition={spring.layout} exit={{ opacity: 0, scale: 0.8, transition: { duration: 0.15 } }} className="list-none" style={{ perspective: 600 }}>
			<motion.a
				href={s.url}
				draggable
				onDragStart={(e) => {
					(e as unknown as DragEvent).dataTransfer?.setData("text/uri-list", s.url);
					onDragStart();
				}}
				onDragEnter={onDragEnter}
				onDragOver={(e) => e.preventDefault()}
				onDragEnd={onDragEnd}
				onClick={(e) => {
					e.preventDefault();
					openUrl(s.url, { newTab: e.ctrlKey || e.metaKey });
				}}
				onAuxClick={(e) => e.button === 1 && (e.preventDefault(), openUrl(s.url, { newTab: true }))}
				onContextMenu={(e) => openMenu(e, menu)}
				onPointerMove={tilt}
				onPointerLeave={() => (rx.set(0), ry.set(0))}
				whileHover="hover"
				whileTap="tap"
				className={`group relative flex flex-col items-center gap-2 rounded-[var(--radius-md)] outline-none ${style === "tiles" ? "w-[90px] py-2" : "w-[68px] py-1.5"} ${dragging ? "opacity-40" : ""}`}
				aria-label={s.title}
			>
				<motion.span
					style={{ rotateX: rx, rotateY: ry }}
					variants={{ hover: { y: -3, scale: 1.04 }, tap: { scale: 0.9, y: 0 } }}
					transition={spring.bouncy}
					className={`spot relative grid place-items-center transition-[background-color,box-shadow] duration-300 ${
						style === "tiles"
							? "size-[54px] rounded-[calc(14px*var(--corner,1))] bg-umbra-2/85 shadow-[inset_0_0_0_1px_var(--color-line),0_10px_30px_-18px_rgba(0,0,0,0.9)] backdrop-blur-sm group-hover:bg-penumbra group-hover:shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-mute)_80%,transparent),0_16px_40px_-18px_rgba(0,0,0,0.95)]"
							: "size-10"
					}`}
				>
					<motion.span variants={{ hover: { scale: 1.12, rotate: -4 }, tap: { scale: 0.92 } }} transition={spring.bouncy} className="grid place-items-center">
						<SiteIcon icon={s.icon} size={style === "tiles" ? 24 : 24} />
					</motion.span>
					{s.favorite && <Star size={9} className="absolute -right-0.5 -top-0.5 fill-dawn text-dawn" />}
					{compatDot(s.url)}
				</motion.span>
				<span className="max-w-full truncate px-0.5 text-[length:calc(12px*var(--text,1))] font-medium text-silver transition-colors duration-200 group-hover:text-corona">{s.title}</span>
			</motion.a>
		</motion.li>
	);
}

function FolderTile({ name, items, style }: { name: string; items: Shortcut[]; style: "tiles" | "minimal" }) {
	const updateShortcut = useStore((s) => s.updateShortcut);
	return (
		<motion.li layout variants={tileIn} transition={spring.layout} className="list-none">
			<motion.button
				whileHover={{ y: -3 }}
				whileTap={{ scale: 0.95 }}
				onClick={(e) =>
					openMenu(e, [
						{ heading: name },
						...items.map((s) => ({ label: s.title, onSelect: () => openUrl(s.url) })),
						{ divider: true },
						{ label: "Ungroup folder", icon: FolderOutput, onSelect: () => items.forEach((s) => updateShortcut(s.id, { folder: undefined })) },
					])
				}
				className={`group flex flex-col items-center gap-2 ${style === "tiles" ? "w-[90px] py-2" : "w-[68px] py-1.5"}`}
				aria-label={`${name} folder, ${items.length} shortcuts`}
			>
				<span className="spot grid size-[54px] grid-cols-2 place-items-center gap-0.5 rounded-[calc(14px*var(--corner,1))] bg-umbra-2/85 p-2 shadow-[inset_0_0_0_1px_var(--color-line)] transition-colors group-hover:bg-penumbra">
					{items.slice(0, 4).map((s) => (
						<SiteIcon key={s.id} icon={s.icon} size={13} />
					))}
				</span>
				<span className="flex max-w-full items-center gap-1 truncate text-[length:calc(12px*var(--text,1))] font-medium text-silver group-hover:text-corona">
					<Folder size={10} /> {name}
				</span>
			</motion.button>
		</motion.li>
	);
}

export function QuickAccess() {
	const shortcuts = useStore((s) => s.shortcuts);
	const setShortcuts = useStore((s) => s.setShortcuts);
	const update = useStore((s) => s.updateShortcut);
	const remove = useStore((s) => s.removeShortcut);
	const style = useStore((s) => s.settings.shortcutStyle);
	const [drag, setDrag] = useState<string | null>(null);
	const [editing, setEditing] = useState<Shortcut | "new" | null>(null);

	const pinned = shortcuts.filter((s) => s.pinned);
	const loose = [...pinned.filter((s) => !s.folder && s.favorite), ...pinned.filter((s) => !s.folder && !s.favorite)];
	const folders = [...new Set(pinned.filter((s) => s.folder).map((s) => s.folder!))];

	const move = (id: string, dir: -1 | 1) => {
		const i = shortcuts.findIndex((s) => s.id === id);
		const j = i + dir;
		if (j < 0 || j >= shortcuts.length) return;
		const next = [...shortcuts];
		[next[i], next[j]] = [next[j], next[i]];
		setShortcuts(next);
	};

	const menuFor = (s: Shortcut): MenuItem[] => [
		{ label: "Open in new tab", icon: Plus, onSelect: () => openUrl(s.url, { newTab: true }) },
		{ label: "Open in private tab", icon: EyeOff, onSelect: () => openUrl(s.url, { private: true }) },
		{ divider: true },
		{ label: "Edit", icon: Pencil, onSelect: () => setEditing(s) },
		{ label: s.favorite ? "Remove from favorites" : "Add to favorites", icon: s.favorite ? StarOff : Star, onSelect: () => update(s.id, { favorite: !s.favorite }) },
		{
			label: "Move to constellation…",
			icon: FolderInput,
			onSelect: () => {
				const name = prompt("Constellation name", folders[0] || "Constellation");
				if (name) update(s.id, { folder: name.slice(0, 24) });
			},
		},
		{ label: "Move left", icon: ArrowLeft, onSelect: () => move(s.id, -1) },
		{ label: "Move right", icon: ArrowRight, onSelect: () => move(s.id, 1) },
		{ label: "Unpin from home", icon: PinOff, onSelect: () => update(s.id, { pinned: false }) },
		{ divider: true },
		{ label: "Remove", icon: Trash2, danger: true, onSelect: () => withUndo(["shortcuts"], () => remove(s.id), `Removed ${s.title}`) },
	];

	const onEnter = (overId: string) => {
		if (!drag || drag === overId) return;
		const next = [...shortcuts];
		const a = next.findIndex((s) => s.id === drag);
		const b = next.findIndex((s) => s.id === overId);
		const [it] = next.splice(a, 1);
		next.splice(b, 0, it);
		setShortcuts(next);
	};

	return (
		<>
			<motion.ul variants={stagger(0.045, 0.05)} initial="hidden" animate="show" className="flex max-w-[760px] flex-wrap justify-center gap-x-1.5 gap-y-1" aria-label="Quick access">
				<AnimatePresence initial={false}>
					{loose.map((s) => (
						<Tile key={s.id} s={s} style={style} dragging={drag === s.id} onDragStart={() => setDrag(s.id)} onDragEnter={() => onEnter(s.id)} onDragEnd={() => setDrag(null)} menu={menuFor(s)} />
					))}
					{folders.map((f) => (
						<FolderTile key={`f-${f}`} name={f} items={pinned.filter((s) => s.folder === f)} style={style} />
					))}
				</AnimatePresence>
				<motion.li layout variants={tileIn} className="list-none">
					<motion.button
						whileHover="hover"
						whileTap={{ scale: 0.92 }}
						onClick={() => setEditing("new")}
						className={`group flex flex-col items-center gap-2 ${style === "tiles" ? "w-[90px] py-2" : "w-[68px] py-1.5"}`}
						aria-label="Add shortcut"
					>
						<span className="grid size-[54px] place-items-center rounded-[calc(14px*var(--corner,1))] border border-dashed border-line text-mute transition-colors duration-200 group-hover:border-silver group-hover:text-corona">
							{/* The plus turns a quarter on hover: "add" reads as an action, not a tile. */}
							<motion.span variants={{ hover: { rotate: 90, scale: 1.1 } }} transition={spring.bouncy} className="grid place-items-center">
								<Plus size={20} strokeWidth={1.5} />
							</motion.span>
						</span>
						<span className="text-[length:calc(12px*var(--text,1))] font-medium text-mute transition-colors group-hover:text-silver">Add</span>
					</motion.button>
				</motion.li>
			</motion.ul>
			<ShortcutEditor value={editing} onClose={() => setEditing(null)} />
		</>
	);
}

// History, bookmarks, website directory, downloads and help.
import { useMemo, useState } from "react";
import { withUndo } from "../lib/undo";
import { motion } from "motion/react";
import { History, Bookmark, LayoutGrid, CircleHelp, Search, Trash2, Upload, FileDown, Plus, EyeOff, Pin, ShieldCheck, TriangleAlert, Ban, CircleDashed, X, Folder, FolderPlus, ExternalLink } from "lucide-react";
import { useStore, type Bookmark as BM } from "../state/store";
import { Sheet, openMenu } from "../components/ui/primitives";
import { SiteIcon } from "../components/ui/SiteIcon";
import { displayUrl, hostOf } from "../lib/url";
import { openUrl } from "../browser/actions";
import { CATEGORIES, SITES, compatOf, siteForUrl, type Category } from "../lib/sites";
import { toast } from "../components/ui/toast";
import { downloadFile, exportBookmarksHtml, parseBookmarksHtml } from "../lib/io";
import { HelpContent } from "./Help";
import { stagger, rise } from "../lib/motion";

function SearchField({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
	return (
		<label className="flex h-9 flex-1 items-center gap-2 rounded-[var(--radius-sm)] bg-umbra-2 px-3 hairline focus-within:bg-penumbra">
			<Search size={14} className="text-mute" />
			<input autoFocus value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} className="flex-1 bg-transparent text-[length:calc(13px*var(--text,1))] outline-none placeholder:text-mute" />
		</label>
	);
}

const dayLabel = (ts: number) => {
	const d = new Date(ts);
	const today = new Date();
	const y = new Date(Date.now() - 86400_000);
	if (d.toDateString() === today.toDateString()) return "Today";
	if (d.toDateString() === y.toDateString()) return "Yesterday";
	return d.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
};

export function HistoryPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
	const history = useStore((s) => s.history);
	const remove = useStore((s) => s.removeHistory);
	const clear = useStore((s) => s.clearHistory);
	const [q, setQ] = useState("");
	const list = useMemo(() => {
		const lq = q.toLowerCase();
		return history.filter((h) => !lq || h.title.toLowerCase().includes(lq) || h.url.toLowerCase().includes(lq)).slice(0, 400);
	}, [history, q]);
	let last = "";
	return (
		<Sheet open={open} onClose={onClose} title="History" icon={History}>
			<div className="sticky top-0 z-10 flex gap-2 border-b border-line bg-umbra p-3">
				<SearchField value={q} onChange={setQ} placeholder="Search history" />
				<button
					onClick={(e) =>
						openMenu(e, [
							{ label: "Clear last hour", onSelect: () => (clear(3600_000), toast("Cleared the last hour")) },
							{ label: "Clear last 24 hours", onSelect: () => (clear(86400_000), toast("Cleared the last 24 hours")) },
							{ label: "Clear all history", danger: true, onSelect: () => withUndo(["history"], clear, "History cleared") },
						])
					}
					className="flex h-9 items-center gap-2 rounded-[var(--radius-sm)] px-3 text-[length:calc(12.5px*var(--text,1))] text-silver hairline hover:bg-umbra-2"
				>
					<Trash2 size={13} /> Clear
				</button>
			</div>
			{list.length === 0 ? (
				<p className="p-10 text-center text-[length:calc(13px*var(--text,1))] text-mute">{q ? "Nothing in your history matches that." : "Sites you visit will appear here. Private tabs are never recorded."}</p>
			) : (
				<ul className="p-2">
					{list.map((h) => {
						const label = dayLabel(h.visitedAt);
						const head = label !== last ? label : null;
						last = label;
						return (
							<li key={h.url}>
								{head && <h3 className="px-3 pb-1 pt-3 text-[length:calc(11.5px*var(--text,1))] text-mute">{head}</h3>}
								<div className="group flex items-center gap-3 rounded-[var(--radius-sm)] px-3 py-1.5 hover:bg-umbra-2">
									<span className="w-12 shrink-0 font-mono text-[length:calc(11px*var(--text,1))] text-mute tabular-nums">{new Date(h.visitedAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}</span>
									<SiteIcon icon={siteForUrl(h.url)?.icon} favicon={h.favicon} size={14} />
									<button onClick={(e) => (openUrl(h.url, { newTab: e.ctrlKey || e.metaKey }), onClose())} className="min-w-0 flex-1 truncate text-left text-[length:calc(13px*var(--text,1))] hover:underline">
										{h.title || hostOf(h.url)}
									</button>
									<span className="hidden max-w-[35%] truncate font-mono text-[length:calc(11px*var(--text,1))] text-mute sm:block">{displayUrl(h.url)}</span>
									<button aria-label={`Remove ${h.title} from history`} onClick={() => withUndo(["history"], () => remove(h.url), `Removed ${h.title || hostOf(h.url)} from history`)} className="text-mute opacity-0 hover:text-corona group-hover:opacity-100 focus:opacity-100">
										<X size={14} />
									</button>
								</div>
							</li>
						);
					})}
				</ul>
			)}
		</Sheet>
	);
}

const BAR = "Bookmarks bar";

export function BookmarksPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
	const bookmarks = useStore((s) => s.bookmarks);
	const saved = useStore((s) => s.settings.bookmarkFolders);
	const set = useStore((s) => s.setSettings);
	const remove = useStore((s) => s.removeBookmark);
	const update = useStore((s) => s.updateBookmark);
	const setBookmarks = useStore((s) => s.setBookmarks);
	const [q, setQ] = useState("");
	const [folder, setFolder] = useState<string | null>(null);
	const [newFolder, setNewFolder] = useState("");
	const [renaming, setRenaming] = useState<string | null>(null);
	const folders = [...new Set([BAR, ...saved, ...bookmarks.map((b) => b.folder)])];
	const filtered = bookmarks.filter((b) => (!q || (b.title + b.url).toLowerCase().includes(q.toLowerCase())) && (folder === null || b.folder === folder));
	const setFolders = (f: string[]) => set({ bookmarkFolders: [...new Set(f)] });
	const restore = (items: BM[], folderList: string[]) => {
		const now = useStore.getState().bookmarks;
		const have = new Set(now.map((b) => b.id));
		setBookmarks([...now, ...items.filter((b) => !have.has(b.id))]);
		setFolders([...useStore.getState().settings.bookmarkFolders, ...folderList]);
	};
	const deleteOne = (b: BM) => {
		remove(b.id);
		toast(`Deleted ${b.title || hostOf(b.url)}`, { action: { label: "Undo", run: () => restore([b], []) } });
	};
	const addFolder = () => {
		const name = newFolder.trim().slice(0, 40);
		if (!name) return;
		if (folders.includes(name)) return toast(`There's already a folder called ${name}. Pick another name.`, { kind: "error" });
		setFolders([...saved, name]);
		setNewFolder("");
		setFolder(name);
	};
	const renameFolder = (from: string, to: string) => {
		const name = to.trim().slice(0, 40);
		setRenaming(null);
		if (!name || name === from) return;
		if (folders.includes(name)) return toast(`There's already a folder called ${name}. Pick another name.`, { kind: "error" });
		setBookmarks(bookmarks.map((b) => (b.folder === from ? { ...b, folder: name } : b)));
		setFolders(saved.map((f) => (f === from ? name : f)));
		if (folder === from) setFolder(name);
	};
	const deleteFolder = (f: string) => {
		const gone = bookmarks.filter((b) => b.folder === f);
		setBookmarks(bookmarks.filter((b) => b.folder !== f));
		setFolders(saved.filter((x) => x !== f));
		setFolder(null);
		toast(`Deleted ${f}${gone.length ? ` and its ${gone.length} bookmark${gone.length === 1 ? "" : "s"}` : ""}`, { action: { label: "Undo", run: () => restore(gone, [f]) } });
	};
	const importFile = async (f?: File) => {
		if (!f) return;
		const text = await f.text();
		let incoming: BM[] = [];
		try {
			incoming = f.name.endsWith(".json") ? (JSON.parse(text) as BM[]).filter((b) => /^https?:/.test(b.url)) : parseBookmarksHtml(text);
		} catch {
			return toast("That file isn't a bookmarks export Shirasaya can read. Export bookmarks as HTML from your browser and try again.", { kind: "error" });
		}
		const existing = new Set(bookmarks.map((b) => b.url));
		const added = incoming.filter((b) => !existing.has(b.url));
		setBookmarks([...bookmarks, ...added]);
		setFolders([...saved, ...added.map((b) => b.folder)]);
		toast(`Imported ${added.length} bookmark${added.length === 1 ? "" : "s"}`, { kind: "success" });
	};
	const chip = (active: boolean) => `flex h-8 w-full items-center gap-2 rounded-[var(--radius-sm)] px-2.5 text-left text-[length:calc(12.5px*var(--text,1))] transition-colors ${active ? "bg-penumbra text-corona" : "text-silver hover:bg-umbra-2"}`;
	return (
		<Sheet
			open={open}
			onClose={onClose}
			title="Bookmarks"
			icon={Bookmark}
			width={860}
			actions={
				<>
					<label className="flex h-8 cursor-pointer items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 text-[length:calc(12px*var(--text,1))] text-silver hover:bg-umbra-2">
						<Upload size={13} /> Import
						<input type="file" accept=".html,.htm,.json" className="sr-only" onChange={(e) => importFile(e.target.files?.[0])} />
					</label>
					<button onClick={() => downloadFile("shirasaya-bookmarks.html", exportBookmarksHtml(bookmarks), "text/html")} className="flex h-8 items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 text-[length:calc(12px*var(--text,1))] text-silver hover:bg-umbra-2">
						<FileDown size={13} /> Export
					</button>
				</>
			}
		>
			<div className="grid min-h-full grid-rows-[auto_1fr] sm:grid-cols-[200px_1fr] sm:grid-rows-1">
				<nav aria-label="Bookmark folders" className="flex flex-col gap-0.5 border-line p-3 sm:border-r">
					<button className={chip(folder === null)} onClick={() => setFolder(null)} aria-pressed={folder === null}>
						<Bookmark size={13} /> <span className="flex-1">All bookmarks</span> <span className="text-[length:calc(11px*var(--text,1))] text-mute">{bookmarks.length}</span>
					</button>
					{folders.map((f) =>
						renaming === f ? (
							<input key={f} autoFocus defaultValue={f} aria-label={`New name for ${f}`} maxLength={40} onBlur={(e) => renameFolder(f, e.target.value)} onKeyDown={(e) => (e.key === "Enter" ? renameFolder(f, e.currentTarget.value) : e.key === "Escape" && setRenaming(null))} className="h-8 rounded-[var(--radius-sm)] bg-umbra-2 px-2.5 text-[length:calc(12.5px*var(--text,1))] text-corona outline-none hairline" />
						) : (
							<button
								key={f}
								className={chip(folder === f)}
								aria-pressed={folder === f}
								onClick={() => setFolder(f)}
								onContextMenu={(e) =>
									f !== BAR &&
									openMenu(e, [
										{ label: "Rename folder", onSelect: () => setRenaming(f) },
										{ label: "Delete folder", icon: Trash2, danger: true, onSelect: () => deleteFolder(f) },
									])
								}
							>
								<Folder size={13} /> <span className="min-w-0 flex-1 truncate">{f}</span> <span className="text-[length:calc(11px*var(--text,1))] text-mute">{bookmarks.filter((b) => b.folder === f).length}</span>
							</button>
						),
					)}
					<form
						className="mt-2 flex gap-1"
						onSubmit={(e) => {
							e.preventDefault();
							addFolder();
						}}
					>
						<input value={newFolder} onChange={(e) => setNewFolder(e.target.value)} maxLength={40} placeholder="New folder" aria-label="New folder name" className="h-8 min-w-0 flex-1 rounded-[var(--radius-sm)] bg-umbra-2 px-2.5 text-[length:calc(12.5px*var(--text,1))] outline-none hairline focus:bg-penumbra" />
						<button type="submit" disabled={!newFolder.trim()} aria-label="Create folder" className="grid size-8 place-items-center rounded-[var(--radius-sm)] text-silver hairline hover:bg-umbra-2 disabled:opacity-40">
							<FolderPlus size={14} />
						</button>
					</form>
				</nav>
				<div className="min-w-0">
					<div className="sticky top-0 z-10 flex items-center gap-2 border-b border-line bg-umbra p-3">
						<div className="min-w-0 flex-1">
							<SearchField value={q} onChange={setQ} placeholder={folder ? `Search ${folder}` : "Search bookmarks"} />
						</div>
						{folder && folder !== BAR && (
							<>
								<button onClick={() => setRenaming(folder)} className="h-8 shrink-0 rounded-[var(--radius-sm)] px-2.5 text-[length:calc(12px*var(--text,1))] text-silver hairline hover:bg-umbra-2">
									Rename
								</button>
								<button onClick={() => deleteFolder(folder)} className="flex h-8 shrink-0 items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 text-[length:calc(12px*var(--text,1))] text-danger hairline hover:bg-umbra-2">
									<Trash2 size={13} /> Delete folder
								</button>
							</>
						)}
					</div>
					{bookmarks.length === 0 ? (
						<p className="p-10 text-center text-[length:calc(13px*var(--text,1))] text-mute">Press the star in the toolbar, or Alt+D, to bookmark a page. You can also import bookmarks exported from Chrome, Edge, Firefox or Safari.</p>
					) : !filtered.length ? (
						<p className="p-10 text-center text-[length:calc(13px*var(--text,1))] text-mute">{q ? `No bookmarks match "${q}".` : `${folder} is empty. Move bookmarks here with the folder menu on each one.`}</p>
					) : (
						<ul className="p-2">
							{filtered.map((b) => (
								<li
									key={b.id}
									className="group flex items-center gap-3 rounded-[var(--radius-sm)] px-3 py-1.5 hover:bg-umbra-2"
									onContextMenu={(e) =>
										openMenu(e, [
											{ label: "Open in new tab", icon: Plus, onSelect: () => openUrl(b.url, { newTab: true }) },
											{ label: "Open in private tab", icon: EyeOff, onSelect: () => openUrl(b.url, { private: true }) },
											{ label: "Delete", icon: Trash2, danger: true, onSelect: () => deleteOne(b) },
										])
									}
								>
									<SiteIcon icon={siteForUrl(b.url)?.icon} size={14} />
									<input
										defaultValue={b.title || hostOf(b.url)}
										aria-label={`Name of bookmark ${b.title || hostOf(b.url)}`}
										title="Click to rename"
										maxLength={120}
										onBlur={(e) => e.target.value.trim() && e.target.value !== b.title && update(b.id, { title: e.target.value.trim() })}
										onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
										className="w-0 min-w-0 flex-1 truncate rounded bg-transparent px-1 text-[length:calc(13px*var(--text,1))] text-corona outline-none focus:bg-penumbra"
									/>
									<button onClick={(e) => (openUrl(b.url, { newTab: e.ctrlKey || e.metaKey }), onClose())} className="hidden max-w-[34%] truncate font-mono text-[length:calc(11px*var(--text,1))] text-mute hover:text-silver hover:underline sm:block">
										{displayUrl(b.url)}
									</button>
									<select value={b.folder} onChange={(e) => update(b.id, { folder: e.target.value })} aria-label={`Folder for ${b.title || hostOf(b.url)}`} className="h-7 max-w-[120px] shrink-0 rounded-[var(--radius-sm)] bg-umbra-2 px-1.5 text-[length:calc(11.5px*var(--text,1))] text-silver outline-none hairline">
										{folders.map((f) => (
											<option key={f} value={f}>
												{f}
											</option>
										))}
									</select>
									<button aria-label={`Open ${b.title || hostOf(b.url)}`} onClick={(e) => (openUrl(b.url, { newTab: e.ctrlKey || e.metaKey }), onClose())} className="grid size-7 place-items-center rounded-[var(--radius-sm)] text-mute hover:text-corona">
										<ExternalLink size={13} />
									</button>
									<button aria-label={`Delete ${b.title}`} onClick={() => deleteOne(b)} className="grid size-7 place-items-center rounded-[var(--radius-sm)] text-mute hover:text-danger">
										<Trash2 size={13} />
									</button>
								</li>
							))}
						</ul>
					)}
				</div>
			</div>
		</Sheet>
	);
}

const COMPAT_UI = {
	works: { I: ShieldCheck, cls: "text-ok", label: "Loads" },
	partial: { I: TriangleAlert, cls: "text-warn", label: "Partial" },
	blocked: { I: Ban, cls: "text-danger", label: "Doesn't work" },
	untested: { I: CircleDashed, cls: "text-mute", label: "Not tested" },
} as const;

export function DirectoryPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
	const [q, setQ] = useState("");
	const [cat, setCat] = useState<Category | "all">("all");
	const shortcuts = useStore((s) => s.shortcuts);
	const addShortcut = useStore((s) => s.addShortcut);
	const updateShortcut = useStore((s) => s.updateShortcut);
	const list = SITES.filter((s) => (cat === "all" || s.category === cat) && (!q || s.name.toLowerCase().includes(q.toLowerCase()) || s.url.includes(q.toLowerCase())));
	return (
		<Sheet open={open} onClose={onClose} title="Website directory" icon={LayoutGrid} width={900}>
			<div className="sticky top-0 z-10 flex flex-col gap-2 border-b border-line bg-umbra p-3">
				<SearchField value={q} onChange={setQ} placeholder="Search websites" />
				<div className="no-scrollbar flex gap-1 overflow-x-auto" role="tablist">
					{[{ id: "all" as const, name: "All" }, ...CATEGORIES].map((c) => (
						<button key={c.id} role="tab" aria-selected={cat === c.id} onClick={() => setCat(c.id)} className={`relative h-7 shrink-0 rounded-[calc(5px*var(--corner,1))] px-2.5 text-[length:calc(12px*var(--text,1))] ${cat === c.id ? "text-corona" : "text-mute hover:text-silver"}`}>
							{cat === c.id && <motion.span layoutId="dir-cat" className="absolute inset-0 rounded-[calc(5px*var(--corner,1))] bg-penumbra" />}
							<span className="relative">{c.name}</span>
						</button>
					))}
				</div>
			</div>
			<motion.ul key={cat} variants={stagger(0.012)} initial="hidden" animate="show" className="grid grid-cols-1 gap-1 p-3 sm:grid-cols-2 lg:grid-cols-3">
				{list.map((s) => {
					const c = compatOf(s.id);
					const U = COMPAT_UI[c.status];
					const sc = shortcuts.find((x) => x.url === s.url);
					return (
						<motion.li key={s.id} variants={rise} className="group flex items-center gap-3 rounded-[var(--radius-md)] p-2.5 hover:bg-umbra-2">
							<span className="grid size-9 shrink-0 place-items-center rounded-[calc(10px*var(--corner,1))] bg-umbra-2 hairline">
								<SiteIcon icon={s.icon} size={18} />
							</span>
							<button onClick={(e) => (openUrl(s.url, { newTab: e.ctrlKey || e.metaKey }), onClose())} className="min-w-0 flex-1 text-left">
								<span className="block truncate text-[length:calc(13px*var(--text,1))]">{s.name}</span>
								<span className={`flex items-center gap-1 text-[length:calc(11px*var(--text,1))] ${U.cls}`} title={c.note}>
									<U.I size={11} /> {U.label}
									{c.note && <span className="truncate text-mute">· {c.note}</span>}
								</span>
							</button>
							<button
								aria-label={sc?.pinned ? `Unpin ${s.name} from home` : `Pin ${s.name} to home`}
								onClick={() => (sc ? updateShortcut(sc.id, { pinned: !sc.pinned }) : addShortcut({ title: s.name, url: s.url, icon: s.icon }))}
								className={`grid size-7 place-items-center rounded-[calc(5px*var(--corner,1))] ${sc?.pinned ? "text-dawn" : "text-mute opacity-0 group-hover:opacity-100 focus:opacity-100"} hover:bg-penumbra [@media(hover:none)]:opacity-100`}
							>
								<Pin size={13} />
							</button>
						</motion.li>
					);
				})}
			</motion.ul>
			<p className="px-6 pb-6 text-[length:calc(11.5px*var(--text,1))] leading-relaxed text-mute">
				Compatibility comes from Shirasaya's automated test run, which loads each site through the proxy and checks that real content renders. It doesn't cover signing in, video DRM or every feature of a site. Sites marked “Not tested” haven't been checked.
			</p>
		</Sheet>
	);
}

export function HelpPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
	return (
		<Sheet open={open} onClose={onClose} title="Help" icon={CircleHelp} width={720}>
			<HelpContent />
		</Sheet>
	);
}

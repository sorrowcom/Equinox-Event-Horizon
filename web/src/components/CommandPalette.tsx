// Ctrl+K command palette: commands, open tabs, bookmarks, history and the site directory in one list.
import { AnimatePresence, motion } from "motion/react";
import { Command, CornerDownLeft, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "../state/store";
import { ACTIONS, openUrl } from "../browser/actions";
import { SITES } from "../lib/sites";
import { displayUrl, HOME } from "../lib/url";
import { SiteIcon } from "./ui/SiteIcon";
import { Kbd } from "./ui/primitives";
import { spring } from "../lib/motion";

type Item = { id: string; section: string; label: string; sub?: string; icon?: React.ReactNode; hint?: string; run: () => void };

export function CommandPalette() {
	const open = useStore((s) => s.paletteOpen);
	const setUI = useStore((s) => s.setUI);
	const tabs = useStore((s) => s.tabs);
	const bookmarks = useStore((s) => s.bookmarks);
	const history = useStore((s) => s.history);
	const keybinds = useStore((s) => s.settings.keybinds);
	const [q, setQ] = useState("");
	const [sel, setSel] = useState(0);
	const listRef = useRef<HTMLDivElement>(null);
	const close = () => setUI({ paletteOpen: false });

	useEffect(() => {
		if (open) {
			setQ("");
			setSel(0);
		}
	}, [open]);

	const items = useMemo<Item[]>(() => {
		const lq = q.toLowerCase().trim();
		const m = (...s: (string | undefined)[]) => !lq || s.some((x) => x && x.toLowerCase().includes(lq));
		const out: Item[] = [];
		for (const t of tabs) if (m(t.title, t.url)) out.push({ id: `tab-${t.id}`, section: "Open tabs", label: t.title || "New tab", sub: t.url === HOME ? undefined : displayUrl(t.url), icon: <SiteIcon favicon={t.favicon} size={14} />, run: () => useStore.getState().activate(t.id) });
		for (const [k, a] of Object.entries(ACTIONS)) if (k !== "palette" && m(a.label)) out.push({ id: `cmd-${k}`, section: "Commands", label: a.label, hint: keybinds[k], icon: <Command size={13} />, run: a.run });
		if (lq) {
			for (const b of bookmarks) if (m(b.title, b.url)) out.push({ id: `bm-${b.id}`, section: "Bookmarks", label: b.title, sub: displayUrl(b.url), icon: <SiteIcon size={14} />, run: () => openUrl(b.url) });
			for (const s of SITES) if (m(s.name, s.url)) out.push({ id: `site-${s.id}`, section: "Websites", label: s.name, sub: displayUrl(s.url), icon: <SiteIcon icon={s.icon} size={14} />, run: () => openUrl(s.url) });
			let n = 0;
			for (const h of history) {
				if (n > 8) break;
				if (m(h.title, h.url)) {
					n++;
					out.push({ id: `h-${h.url}`, section: "History", label: h.title, sub: displayUrl(h.url), icon: <SiteIcon favicon={h.favicon} size={14} />, run: () => openUrl(h.url) });
				}
			}
			out.push({ id: "search", section: "Search", label: `Search for “${q.trim()}”`, icon: <Search size={13} />, run: () => openUrl(q) });
		}
		return out.slice(0, 60);
	}, [q, tabs, bookmarks, history, keybinds]);

	useEffect(() => setSel(0), [q]);
	useEffect(() => {
		listRef.current?.querySelector(`[data-idx="${sel}"]`)?.scrollIntoView({ block: "nearest" });
	}, [sel]);

	const run = (it?: Item) => {
		if (!it) return;
		close();
		it.run();
	};

	let lastSection = "";
	return (
		<AnimatePresence>
			{open && (
				<motion.div className="fixed inset-0 z-[90] flex justify-center px-3 pt-[12vh]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.12 } }}>
					<div className="absolute inset-0 bg-void/60 backdrop-blur-[2px]" onClick={close} />
					<motion.div
						role="dialog"
						aria-label="Command palette"
						initial={{ opacity: 0, y: -12, scale: 0.98 }}
						animate={{ opacity: 1, y: 0, scale: 1, transition: spring.snappy }}
						exit={{ opacity: 0, y: -6, scale: 0.99, transition: { duration: 0.12 } }}
						className="lg relative flex h-fit max-h-[62vh] w-full max-w-[620px] flex-col overflow-hidden rounded-[var(--radius-lg)] border border-line bg-umbra shadow-[0_40px_120px_-30px_rgba(0,0,0,1)]"
					>
						<div className="flex h-12 items-center gap-3 border-b border-line px-4">
							<Search size={16} className="text-mute" />
							<input
								autoFocus
								value={q}
								onChange={(e) => setQ(e.target.value)}
								onKeyDown={(e) => {
									if (e.key === "ArrowDown") (e.preventDefault(), setSel((s) => Math.min(items.length - 1, s + 1)));
									else if (e.key === "ArrowUp") (e.preventDefault(), setSel((s) => Math.max(0, s - 1)));
									else if (e.key === "Enter") run(items[sel]);
									else if (e.key === "Escape") close();
								}}
								placeholder="Type a command, tab, bookmark or site"
								aria-label="Command"
								className="flex-1 bg-transparent text-[length:calc(14.5px*var(--text,1))] outline-none placeholder:text-mute"
							/>
							<Kbd combo="Esc" />
						</div>
						<div ref={listRef} className="min-h-0 flex-1 overflow-y-auto p-1.5" role="listbox">
							{items.length === 0 && <p className="px-3 py-6 text-center text-[length:calc(13px*var(--text,1))] text-mute">No matches. Press Enter to search the web.</p>}
							{items.map((it, i) => {
								const head = it.section !== lastSection ? it.section : null;
								lastSection = it.section;
								return (
									<div key={it.id}>
										{head && <div className="px-2.5 pb-1 pt-2.5 text-[length:calc(11px*var(--text,1))] text-mute">{head}</div>}
										<div
											data-idx={i}
											role="option"
											aria-selected={i === sel}
											onPointerMove={() => setSel(i)}
											onClick={() => run(it)}
											className="relative flex cursor-pointer items-center gap-3 rounded-[var(--radius-sm)] px-2.5 py-2 text-[length:calc(13px*var(--text,1))]"
										>
											{i === sel && <motion.span layoutId="palette-sel" transition={{ type: "spring", stiffness: 700, damping: 50 }} className="absolute inset-0 rounded-[var(--radius-sm)] bg-penumbra" />}
											<span className="relative grid size-5 place-items-center text-silver">{it.icon}</span>
											<span className="relative min-w-0 flex-1 truncate">{it.label}</span>
											{it.sub && <span className="relative max-w-[40%] truncate font-mono text-[length:calc(11px*var(--text,1))] text-mute">{it.sub}</span>}
											{it.hint && (
												<span className="relative">
													<Kbd combo={it.hint} />
												</span>
											)}
											{i === sel && !it.hint && <CornerDownLeft size={12} className="relative text-mute" />}
										</div>
									</div>
								);
							})}
						</div>
					</motion.div>
				</motion.div>
			)}
		</AnimatePresence>
	);
}

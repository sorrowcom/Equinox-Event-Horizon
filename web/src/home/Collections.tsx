// Shortcut collections under the search bar: your shortcuts, popular sites, recent and most visited.
// The switcher is deliberately quiet; it only brightens on hover so the home page stays calm.
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { useStore } from "../state/store";
import { POPULAR, SITES, compatOf, siteForUrl } from "../lib/sites";
import { SiteIcon } from "../components/ui/SiteIcon";
import { openUrl } from "../browser/actions";
import { ease, spring, stagger, tileIn } from "../lib/motion";
import { hostOf } from "../lib/url";
import { toast } from "../components/ui/toast";

type Item = { key: string; title: string; url: string; icon?: string; favicon?: string };
type Coll = "shortcuts" | "popular" | "recent" | "frequent";

const STATUS_LABEL = { works: "Loads through Shirasaya", partial: "Partly works", blocked: "Doesn't work through the proxy", untested: "Not tested yet" } as const;

function SimpleTile({ it, onAdd }: { it: Item; onAdd?: () => void }) {
	const site = siteForUrl(it.url);
	const c = site ? compatOf(site.id) : null;
	const dot = c && c.status !== "works" ? (c.status === "partial" ? "bg-warn" : c.status === "blocked" ? "bg-danger" : "bg-mute") : "";
	return (
		<motion.li layout variants={tileIn} className="group/tile relative list-none">
			<motion.a
				href={it.url}
				onClick={(e) => {
					e.preventDefault();
					openUrl(it.url, { newTab: e.ctrlKey || e.metaKey });
				}}
				title={c ? `${it.title}: ${STATUS_LABEL[c.status]}${c.note ? `. ${c.note}` : ""}` : it.title}
				whileHover="hover"
				whileTap={{ scale: 0.92 }}
				className="group relative flex w-[90px] flex-col items-center gap-2 py-2 outline-none"
			>
				<motion.span variants={{ hover: { y: -3 } }} transition={spring.bouncy} className="spot relative grid size-[54px] place-items-center rounded-[calc(14px*var(--corner,1))] bg-umbra-2/85 shadow-[inset_0_0_0_1px_var(--color-line)] backdrop-blur-sm transition-colors group-hover:bg-penumbra">
					<motion.span variants={{ hover: { scale: 1.12 } }} transition={spring.bouncy} className="grid place-items-center">
						<SiteIcon icon={it.icon} favicon={it.favicon} size={24} />
					</motion.span>
					{dot && <span className={`absolute right-1.5 top-1.5 size-1.5 rounded-full ${dot}`} />}
				</motion.span>
				<span className="max-w-full truncate px-0.5 text-[length:calc(12px*var(--text,1))] font-medium text-silver group-hover:text-corona">{it.title}</span>
			</motion.a>
			{onAdd && (
				<button
					aria-label={`Add ${it.title} to shortcuts`}
					onClick={(e) => {
						e.preventDefault();
						e.stopPropagation();
						onAdd();
					}}
					className="absolute right-[11px] top-[3px] grid size-5 scale-75 place-items-center rounded-full bg-corona text-void opacity-0 shadow transition-all group-hover/tile:scale-100 group-hover/tile:opacity-100 focus:scale-100 focus:opacity-100"
				>
					<Plus size={12} strokeWidth={2.5} />
				</button>
			)}
		</motion.li>
	);
}

export function Collections({ children, showRecent }: { children: ReactNode; showRecent: boolean }) {
	const [coll, setColl] = useState<Coll>("shortcuts");
	const history = useStore((s) => s.history);
	const shortcuts = useStore((s) => s.shortcuts);
	const addShortcut = useStore((s) => s.addShortcut);
	const tabs: { id: Coll; label: string }[] = [
		{ id: "shortcuts", label: "Shortcuts" },
		{ id: "popular", label: "Popular" },
		...(showRecent && history.length ? ([{ id: "recent", label: "Recent" }, { id: "frequent", label: "Most visited" }] as const) : []),
	];
	const items = useMemo<Item[]>(() => {
		if (coll === "popular") return POPULAR.map((id) => SITES.find((s) => s.id === id)!).map((s) => ({ key: s.id, title: s.name, url: s.url, icon: s.icon }));
		const list = coll === "recent" ? history.slice(0, 12) : [...history].filter((h) => h.visits > 1).sort((a, b) => b.visits - a.visits).slice(0, 12);
		return list.map((h) => ({ key: h.url, title: h.title || hostOf(h.url), url: h.url, icon: siteForUrl(h.url)?.icon, favicon: h.favicon }));
	}, [coll, history]);
	const add = (it: Item) => {
		if (shortcuts.some((s) => s.url === it.url)) return toast(`${it.title} is already in your shortcuts`);
		addShortcut({ title: it.title, url: it.url, icon: it.icon });
		toast(`Added ${it.title} to shortcuts`, { kind: "success" });
	};
	return (
		<div className="flex flex-col items-center">
			<AnimatePresence mode="wait" initial={false}>
				<motion.div key={coll} initial={{ opacity: 0, y: 8, filter: "blur(4px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} exit={{ opacity: 0, y: -6, filter: "blur(4px)" }} transition={{ duration: 0.28, ease: ease.out }}>
					{coll === "shortcuts" ? (
						children
					) : items.length ? (
						<motion.ul variants={stagger(0.025)} initial="hidden" animate="show" className="flex max-w-[760px] flex-wrap justify-center gap-x-1.5 gap-y-1" aria-label={tabs.find((t) => t.id === coll)?.label}>
							{items.map((it) => (
								<SimpleTile key={it.key} it={it} onAdd={() => add(it)} />
							))}
						</motion.ul>
					) : (
						<p className="py-6 text-[length:calc(12.5px*var(--text,1))] text-mute">Sites you visit more than once show up here.</p>
					)}
				</motion.div>
			</AnimatePresence>
			{tabs.length > 1 && (
				<div role="tablist" aria-label="Shortcut collections" className="mt-4 flex items-center gap-0.5 rounded-full p-0.5 opacity-85 transition-opacity duration-300 hover:opacity-100 focus-within:opacity-100">
					{tabs.map((t) => (
						<button key={t.id} role="tab" aria-selected={coll === t.id} onClick={() => setColl(t.id)} className={`relative rounded-full px-3 py-1 text-[length:calc(11.5px*var(--text,1))] transition-colors ${coll === t.id ? "text-corona" : "text-mute hover:text-silver"}`}>
							{coll === t.id && <motion.span layoutId="coll-pill" transition={spring.snappy} className="absolute inset-0 rounded-full bg-umbra-2 shadow-[inset_0_0_0_1px_var(--color-line)]" />}
							<span className="relative">{t.label}</span>
						</button>
					))}
				</div>
			)}
		</div>
	);
}

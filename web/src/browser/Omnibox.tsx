// Combined search and address input with animated suggestions. Used in the toolbar and on Home.
import { AnimatePresence, motion } from "motion/react";
import { dataSaverOn } from "../lib/perf";
import { ArrowUpRight, ArrowRight, ChevronDown, Clock, Search, Star, Globe2, AppWindow, Check } from "lucide-react";
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { useStore } from "../state/store";
import { SEARCH_ENGINES, displayUrl, resolveInput, type SearchEngineId } from "../lib/url";
import { SITES } from "../lib/sites";
import { SiteIcon } from "../components/ui/SiteIcon";
import { ease, spring } from "../lib/motion";
import { openMenu } from "../components/ui/primitives";
import { HOME } from "../lib/url";
import { openUrl } from "./actions";

type Suggestion = { kind: "search" | "url" | "history" | "bookmark" | "site" | "recent-search" | "tab"; label: string; sub?: string; value: string; icon?: string; favicon?: string; tabId?: string };

const GROUP: Record<Suggestion["kind"], string> = { url: "", search: "Search", "recent-search": "Recent searches", tab: "Open tabs", site: "Quick access", bookmark: "Bookmarks", history: "History" };
const ENGINE_ICON: Partial<Record<SearchEngineId, string>> = { duckduckgo: "siDuckduckgo", brave: "siBrave", google: "siGoogle", wikipedia: "siWikipedia" };

export function EngineIcon({ id, size = 15 }: { id: SearchEngineId; size?: number }) {
	const icon = ENGINE_ICON[id];
	if (icon) return <SiteIcon icon={icon} size={size} />;
	// No brand mark available: a lettered disc rather than an imitation of the logo.
	return (
		<span className="grid place-items-center rounded-full bg-penumbra font-semibold text-silver" style={{ width: size + 2, height: size + 2, fontSize: size * 0.62 }}>
			{SEARCH_ENGINES[id].name[0]}
		</span>
	);
}

function useRemoteSuggestions(q: string, enabled: boolean) {
	const [list, setList] = useState<string[]>([]);
	useEffect(() => {
		if (!enabled || dataSaverOn() || q.length < 2 || /^https?:\/\//.test(q)) return setList([]);
		const ctl = new AbortController();
		const t = setTimeout(() => {
			fetch(`/api/suggest?q=${encodeURIComponent(q)}`, { signal: ctl.signal })
				.then((r) => (r.ok ? r.json() : []))
				.then((d: string[]) => setList(Array.isArray(d) ? d.slice(0, 5) : []))
				.catch(() => {});
		}, 140);
		return () => {
			clearTimeout(t);
			ctl.abort();
		};
	}, [q, enabled]);
	return list;
}

function score(text: string, q: string) {
	const i = text.toLowerCase().indexOf(q);
	return i < 0 ? -1 : i === 0 ? 3 : 1;
}

export type OmniboxHandle = { focus: () => void };

export const Omnibox = forwardRef<OmniboxHandle, { value: string; variant: "toolbar" | "hero"; onSubmitted?: () => void; autoFocus?: boolean }>(function Omnibox({ value, variant, onSubmitted, autoFocus }, fwd) {
	const inputRef = useRef<HTMLInputElement>(null);
	// Read once: the hero placeholder only needs to fit the width the page opened at.
	const narrow = useMemo(() => matchMedia("(max-width: 480px)").matches, []);
	const [focused, setFocused] = useState(false);
	const [text, setText] = useState("");
	const [sel, setSel] = useState(0);
	const [dirty, setDirty] = useState(false);
	const history = useStore((s) => s.history);
	const bookmarks = useStore((s) => s.bookmarks);
	const searches = useStore((s) => s.searchHistory);
	const engine = useStore((s) => s.settings.searchEngine);
	const tabs = useStore((s) => s.tabs);
	const suggestOn = useStore((s) => s.settings.searchSuggestions);
	useImperativeHandle(fwd, () => ({ focus: () => inputRef.current?.focus() }));

	useEffect(() => {
		if (!focused) setText(value);
	}, [value, focused]);

	const q = dirty ? text.trim() : "";
	const remote = useRemoteSuggestions(q, suggestOn && focused);

	const suggestions = useMemo<Suggestion[]>(() => {
		const lq = q.toLowerCase();
		if (!focused) return [];
		if (!lq) {
			return [
				...searches.slice(0, 3).map((s) => ({ kind: "recent-search" as const, label: s, value: s })),
				...history.slice(0, 4).map((h) => ({ kind: "history" as const, label: h.title, sub: displayUrl(h.url), value: h.url, favicon: h.favicon })),
			];
		}
		const out: (Suggestion & { s: number })[] = [];
		const seen = new Set<string>();
		const push = (x: Suggestion, s: number) => {
			if (s < 0 || seen.has(x.value)) return;
			seen.add(x.value);
			out.push({ ...x, s });
		};
		for (const t of tabs) if (t.url !== HOME && !t.private) push({ kind: "tab", label: t.title, sub: "Switch to tab", value: t.url, favicon: t.favicon, tabId: t.id }, Math.max(score(t.title, lq), score(t.url, lq)) + 1.2);
		for (const site of SITES) push({ kind: "site", label: site.name, sub: displayUrl(site.url), value: site.url, icon: site.icon }, Math.max(score(site.name, lq), score(site.url, lq)) + 1);
		for (const b of bookmarks) push({ kind: "bookmark", label: b.title, sub: displayUrl(b.url), value: b.url }, Math.max(score(b.title, lq), score(b.url, lq)) + 0.5);
		for (const h of history.slice(0, 800)) push({ kind: "history", label: h.title, sub: displayUrl(h.url), value: h.url, favicon: h.favicon }, Math.max(score(h.title, lq), score(h.url, lq)) + Math.min(h.visits, 10) / 20);
		// Keep each kind together, so the categories read as groups.
		const order: Suggestion["kind"][] = ["tab", "site", "bookmark", "history"];
		const local = out.sort((a, b) => b.s - a.s).slice(0, 6).sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
		const resolved = resolveInput(q, engine);
		const isUrl = /^https?:\/\//.test(resolved) && !resolved.startsWith(SEARCH_ENGINES[engine].url.split("%s")[0]);
		const head: Suggestion = isUrl ? { kind: "url", label: displayUrl(resolved), sub: "Go to site", value: resolved } : { kind: "search", label: q, sub: `Search ${SEARCH_ENGINES[engine].name}`, value: q };
		const rem = remote.filter((r) => r.toLowerCase() !== lq).slice(0, 4).map((r) => ({ kind: "search" as const, label: r, value: r }));
		const recent = searches.filter((s) => s.toLowerCase().startsWith(lq) && s.toLowerCase() !== lq).slice(0, 2).map((s) => ({ kind: "recent-search" as const, label: s, value: s }));
		return [head, ...rem, ...recent, ...local].slice(0, 10);
	}, [q, focused, history, bookmarks, searches, remote, engine, tabs]);

	useEffect(() => setSel(0), [q]);

	const submit = (v: string, opts: { newTab?: boolean; tabId?: string } = {}) => {
		if (opts.tabId) {
			useStore.getState().activate(opts.tabId);
			setDirty(false);
			inputRef.current?.blur();
			return;
		}
		if (!v.trim()) return;
		openUrl(v, opts);
		setDirty(false);
		inputRef.current?.blur();
		onSubmitted?.();
	};

	const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
		if (e.key === "ArrowDown") {
			e.preventDefault();
			setSel((s) => Math.min(suggestions.length - 1, s + 1));
		} else if (e.key === "ArrowUp") {
			e.preventDefault();
			setSel((s) => Math.max(0, s - 1));
		} else if (e.key === "Enter") {
			e.preventDefault();
			const pick = dirty && suggestions[sel] ? suggestions[sel] : null;
			submit(pick ? pick.value : text, { newTab: e.altKey || e.metaKey, tabId: pick?.tabId });
		} else if (e.key === "Escape") {
			setText(value);
			setDirty(false);
			inputRef.current?.blur();
		}
	};

	const hero = variant === "hero";
	const open = focused && suggestions.length > 0 && (dirty || hero || !value);

	return (
		<div className={`relative ${hero ? "w-full" : "min-w-0 flex-1"}`}>
			<div
				className={`group relative flex items-center gap-2.5 transition-[background-color,box-shadow] duration-200 ${
					hero
						? "lg lg-dense ring-sweep h-[62px] rounded-[calc(16px*var(--corner,1))] bg-umbra/75 pl-5 pr-2.5 shadow-[inset_0_0_0_1px_var(--color-line),0_30px_80px_-40px_rgba(0,0,0,1)] backdrop-blur-xl focus-within:bg-umbra/90 focus-within:shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-mute)_70%,transparent),0_30px_90px_-40px_rgba(0,0,0,1)]"
						: "h-8 rounded-[var(--radius-sm)] bg-umbra-2 px-2.5 hairline focus-within:bg-penumbra"
				}`}
			>
				<motion.span animate={focused ? { scale: 1.08, rotate: -8 } : { scale: 1, rotate: 0 }} transition={spring.snappy} className="grid shrink-0 place-items-center text-mute">
					<Search size={hero ? 19 : 14} strokeWidth={1.75} />
				</motion.span>
				<input
					ref={inputRef}
					value={text}
					autoFocus={autoFocus}
					spellCheck={false}
					autoCapitalize="off"
					autoComplete="off"
					enterKeyHint="go"
					aria-label="Search or enter address"
					role="combobox"
					aria-expanded={open}
					aria-controls="omnibox-list"
					placeholder={hero ? (narrow ? "Search or enter a URL" : "Search the web or enter a URL") : "Search or enter address"}
					onFocus={(e) => {
						setFocused(true);
						setText(value.startsWith("equinox://home") ? "" : value);
						requestAnimationFrame(() => e.target.select());
					}}
					onBlur={() => setTimeout(() => setFocused(false), 120)}
					onChange={(e) => {
						setText(e.target.value);
						setDirty(true);
					}}
					onKeyDown={onKey}
					className={`min-w-0 flex-1 bg-transparent text-corona outline-none focus-visible:outline-none placeholder:text-mute ${hero ? "text-[length:calc(16px*var(--text,1))]" : "font-mono text-[length:calc(12.5px*var(--text,1))]"} ${!focused && !hero ? "text-silver" : ""}`}
				/>
				{hero && (
					<>
						<button
							type="button"
							aria-label={`Search engine: ${SEARCH_ENGINES[engine].name}. Change`}
							onMouseDown={(e) => e.preventDefault()}
							onClick={(e) => {
								const r = e.currentTarget.getBoundingClientRect();
								openMenu({ clientX: r.left - 120, clientY: r.bottom + 8 }, [
									{ heading: "Search with" },
									...(Object.keys(SEARCH_ENGINES) as SearchEngineId[]).map((id) => ({
										label: SEARCH_ENGINES[id].name,
										icon: id === engine ? Check : undefined,
										onSelect: () => useStore.getState().setSettings({ searchEngine: id }),
									})),
								]);
							}}
							className="flex h-9 items-center gap-1 rounded-[calc(10px*var(--corner,1))] px-2 text-mute transition-colors hover:bg-penumbra hover:text-corona"
						>
							<AnimatePresence mode="popLayout" initial={false}>
								<motion.span key={engine} initial={{ opacity: 0, scale: 0.6, rotate: -30 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} exit={{ opacity: 0, scale: 0.6 }} transition={spring.bouncy} className="grid place-items-center">
									<EngineIcon id={engine} size={16} />
								</motion.span>
							</AnimatePresence>
							<ChevronDown size={13} />
						</button>
						<motion.button
							type="button"
							aria-label="Go"
							onMouseDown={(e) => e.preventDefault()}
							onClick={() => submit(text)}
							initial="rest"
							animate="rest"
							whileHover="hover"
							whileTap={{ scale: 0.9 }}
							transition={spring.snappy}
							className="ml-1 grid size-[42px] shrink-0 place-items-center overflow-hidden rounded-[calc(11px*var(--corner,1))] bg-corona text-void shadow-[0_6px_20px_-6px_rgba(255,255,255,0.35)]"
						>
							{/* The arrow slides out and a fresh one slides in: a small "go" gesture. */}
							<span className="relative grid size-5 place-items-center overflow-hidden">
								<motion.span variants={{ rest: { x: 0 }, hover: { x: 18 } }} transition={spring.snappy} className="absolute">
									<ArrowRight size={18} strokeWidth={2} />
								</motion.span>
								<motion.span variants={{ rest: { x: -18 }, hover: { x: 0 } }} transition={spring.snappy} className="absolute">
									<ArrowRight size={18} strokeWidth={2} />
								</motion.span>
							</span>
						</motion.button>
					</>
				)}
			</div>
			<AnimatePresence>
				{open && (
					<motion.ul
						id="omnibox-list"
						role="listbox"
						initial={{ opacity: 0, y: -6, scale: 0.99 }}
						animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: 0.18, ease: ease.out, staggerChildren: 0.018 } }}
						exit={{ opacity: 0, y: -4, transition: { duration: 0.1 } }}
						className={`lg lg-dense absolute left-0 right-0 z-50 mt-2 max-h-[60vh] overflow-y-auto rounded-[calc(14px*var(--corner,1))] border border-line bg-umbra-2/95 p-1.5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.95)] backdrop-blur-xl ${hero ? "text-[length:calc(14px*var(--text,1))]" : "text-[length:calc(13px*var(--text,1))]"}`}
					>
						{suggestions.map((s, i) => [
							GROUP[s.kind] && GROUP[s.kind] !== GROUP[suggestions[i - 1]?.kind] ? (
								<li key={`h-${s.kind}-${i}`} role="presentation" className="px-2.5 pb-1 pt-2 text-[length:calc(11px*var(--text,1))] font-medium text-mute first:pt-1">
									{GROUP[s.kind]}
								</li>
							) : null,
							<motion.li
								key={s.kind + s.value}
								role="option"
								aria-selected={i === sel}
								variants={{ hidden: { opacity: 0, x: -4 }, show: { opacity: 1, x: 0 } }}
								initial="hidden"
								animate="show"
								onPointerEnter={() => setSel(i)}
								onMouseDown={(e) => {
									e.preventDefault();
									submit(s.value, { newTab: e.button === 1, tabId: s.tabId });
								}}
								className="relative flex cursor-pointer items-center gap-3 rounded-[var(--radius-sm)] px-2.5 py-2"
							>
								{i === sel && <motion.span layoutId={`omni-sel-${variant}`} className="absolute inset-0 rounded-[var(--radius-sm)] bg-penumbra" transition={{ type: "spring", stiffness: 600, damping: 45 }} />}
								<span className="relative grid size-5 place-items-center text-mute">
									{s.kind === "tab" ? (
										<AppWindow size={14} />
									) : s.kind === "site" ? (
										<SiteIcon icon={s.icon} size={15} />
									) : s.kind === "history" ? (
										s.favicon ? <SiteIcon favicon={s.favicon} size={15} /> : <Clock size={14} />
									) : s.kind === "bookmark" ? (
										<Star size={14} />
									) : s.kind === "url" ? (
										<Globe2 size={14} />
									) : s.kind === "recent-search" ? (
										<Clock size={14} />
									) : (
										<Search size={14} />
									)}
								</span>
								<span className="relative min-w-0 flex-1 truncate text-corona">{s.label}</span>
								{s.sub && <span className="relative hidden max-w-[45%] truncate font-mono text-[length:calc(11.5px*var(--text,1))] text-mute sm:block">{s.sub}</span>}
								{i === sel && <ArrowUpRight size={13} className="relative text-mute" />}
							</motion.li>,
						])}
					</motion.ul>
				)}
			</AnimatePresence>
		</div>
	);
});

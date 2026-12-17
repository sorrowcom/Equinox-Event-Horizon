// One proxied tab. The iframe stays mounted while the tab is in the background so its page state
// survives tab switches; suspended tabs unmount it and reload on activation.
import { memo, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { RotateCw, ShieldAlert, ExternalLink, Moon } from "lucide-react";
import { createFrame, frameError, readFrameMeta, sessionFor, type ScramFrame } from "../proxy/engine";
import { ensureRelay } from "../lib/relays";
import { explainFailure, type Failure } from "../lib/diagnostics";
import { useStore, type Tab } from "../state/store";
import { HOME, SEARCH_ENGINES, blockedSearch, hostOf, unproxy, type SearchEngineId } from "../lib/url";
import { applyZoom, registerFrame, setMuted, unregisterFrame } from "./frames";
import type { CSSProperties } from "react";
import { handleKey, openExternally, searchWith } from "./actions";
import { compatOf, siteForUrl } from "../lib/sites";
import { useDownloads } from "../lib/downloads";
import { DownloadCard } from "../panels/Downloads";

const SLOW_MS = 20_000;

function ProxyTab({ tab, active, box }: { tab: Tab; active: boolean; box?: CSSProperties }) {
	const ref = useRef<HTMLIFrameElement>(null);
	const frameRef = useRef<ScramFrame | null>(null);
	const navSeen = useRef(-1);
	const [slow, setSlow] = useState(false);
	const [failure, setFailure] = useState<Failure | null>(null);
	const [blocked, setBlocked] = useState<SearchEngineId | null>(null);
	const retried = useRef(false);
	const update = useStore((s) => s.updateTab);

	// Create the Scramjet frame once per mount.
	useEffect(() => {
		let disposed = false;
		const el = ref.current!;
		const id = tab.id;
		const S = useStore.getState;
		const isolated = !!S().workspaces.find((w) => w.id === tab.workspaceId)?.isolated;
		createFrame(el, sessionFor(tab, isolated), {
			onUrl(url) {
				const real = unproxy(url);
				if (!/^https?:/.test(real)) return;
				const t = S().tabs.find((x) => x.id === id);
				if (t && t.url !== real) S().updateTab(id, { url: real });
			},
			onNewTab(url) {
				S().newTab(url, { private: tab.private, after: id, background: false });
			},
			onLoad() {
				const t = S().tabs.find((x) => x.id === id);
				if (!t) return;
				const raw = frameError(el);
				if (raw) {
					S().updateTab(id, { loading: false, title: hostOf(t.url) || t.url });
					// One automatic retry covers a dropped or restarting connection; if the relay is down, failover may move to a backup first.
					if (!retried.current) {
						retried.current = true;
						ensureRelay().then((ok) => {
							if (ok) {
								S().updateTab(id, { loading: true });
								frameRef.current?.reload();
							} else explainFailure(t.url, raw).then(setFailure);
						});
					} else explainFailure(t.url, raw).then(setFailure);
					return;
				}
				retried.current = false;
				setFailure(null);
				const meta = readFrameMeta(el);
				// Scramjet reports real URLs; load the icon through this frame's proxy prefix so it
				// never contacts the site directly. Without <link rel=icon>, try /favicon.ico.
				let favicon: string | undefined;
				try {
					const real = meta.favicon && /^https?:/.test(meta.favicon) ? meta.favicon : new URL(t.url).origin + "/favicon.ico";
					const prefix = frameRef.current?.prefix;
					if (prefix) favicon = prefix + encodeURIComponent(real);
				} catch {}
				const title = meta.title || hostOf(t.url) || t.url;
				let here = t.url;
				try {
					here = unproxy(el.contentWindow!.location.href);
				} catch {}
				setBlocked(t.query ? blockedSearch(here, title) : null);
				S().updateTab(id, { loading: false, title, favicon, error: undefined });
				if (!t.private) S().addHistory({ url: t.url, title, favicon });
				if (t.muted) setMuted(id, true);
				const z = S().siteZoom[hostOf(t.url)];
				if (z && z !== 1) applyZoom(id, z);
				// Shortcuts must keep working while focus is inside the page.
				try {
					const w = el.contentWindow!;
					w.addEventListener("keydown", (e) => handleKey(e), true);
					w.addEventListener("pagehide", () => S().updateTab(id, { loading: true }));
				} catch {}
			},
		})
			.then((frame) => {
				if (disposed) return;
				frameRef.current = frame;
				registerFrame(id, { frame, el });
				navSeen.current = useStore.getState().tabs.find((x) => x.id === id)?.navSeq ?? 0;
				frame.go(useStore.getState().tabs.find((x) => x.id === id)!.url);
			})
			.catch((err) => update(id, { loading: false, error: err instanceof Error ? err.message : String(err) }));
		return () => {
			disposed = true;
			unregisterFrame(id);
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [tab.id]);

	// Navigate when the address bar (or anything else) bumps navSeq.
	useEffect(() => {
		const f = frameRef.current;
		if (!f || tab.navSeq === navSeen.current) return;
		navSeen.current = tab.navSeq;
		retried.current = false;
		setFailure(null);
		setBlocked(null);
		if (tab.url !== HOME) f.go(tab.url);
	}, [tab.navSeq, tab.url]);

	useEffect(() => {
		if (!tab.loading) return setSlow(false);
		const t = setTimeout(() => setSlow(true), SLOW_MS);
		return () => clearTimeout(t);
	}, [tab.loading, tab.navSeq]);

	const site = siteForUrl(tab.url);
	const compat = site ? compatOf(site.id) : null;
	const dl = useDownloads((s) => (s.byTab[tab.id] ? s.list.find((d) => d.id === s.byTab[tab.id]) : undefined));
	const showDl = dl && dl.url === tab.url;

	return (
		<div className={`absolute ${box ? "" : "inset-0"} ${active ? "" : "pointer-events-none invisible"}`} style={box} aria-hidden={!active}>
			<iframe ref={ref} className="eqx-frame" title={tab.title} allow="autoplay; fullscreen; clipboard-write; encrypted-media; picture-in-picture" allowFullScreen />
			{showDl && (
				<DownloadCard
					d={dl}
					onClose={() => useStore.getState().closeTab(tab.id)}
					onShowAll={() => useStore.getState().setUI({ panel: "downloads" })}
				/>
			)}
			<AnimatePresence>
				{blocked && tab.query && <SearchBlocked key="sb" engine={blocked} onPick={(e) => searchWith(tab.id, e)} />}
			</AnimatePresence>
			<AnimatePresence>
				{tab.error && <ErrorView key="err" title="Shirasaya couldn't start the proxy" detail={tab.error} onRetry={() => location.reload()} />}
				{!tab.error && failure && (
					<ErrorView
						key="fail"
						title={failure.title}
						detail={failure.detail}
						onRetry={() => {
							setFailure(null);
							retried.current = true;
							update(tab.id, { loading: true });
							frameRef.current?.reload();
						}}
						onDirect={() => openExternally(tab.id)}
					/>
				)}
				{!tab.error && slow && tab.loading && (
					<motion.div
						key="slow"
						initial={{ opacity: 0, y: 8 }}
						animate={{ opacity: 1, y: 0 }}
						exit={{ opacity: 0 }}
						className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-3 rounded-[var(--radius-md)] border border-line bg-umbra-2/95 px-4 py-2.5 text-[length:calc(12.5px*var(--text,1))] text-silver shadow-xl"
					>
						<span>{hostOf(tab.url)} is taking longer than usual.</span>
						{compat && compat.status !== "works" && compat.status !== "untested" && <span className="text-warn">Known issue: {compat.note || compat.status}</span>}
						<button className="flex items-center gap-1.5 text-corona hover:text-dawn" onClick={() => frameRef.current?.reload()}>
							<RotateCw size={13} /> Retry
						</button>
						<button className="flex items-center gap-1.5 text-corona hover:text-dawn" onClick={() => openExternally(tab.id)}>
							<ExternalLink size={13} /> Open directly
						</button>
					</motion.div>
				)}
			</AnimatePresence>
		</div>
	);
}

export function ErrorView({ title, detail, onRetry, onDirect }: { title: string; detail: string; onRetry: () => void; onDirect?: () => void }) {
	return (
		<motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.2 } }} className="absolute inset-0 grid place-items-center overflow-hidden bg-void">
			{/* A slow eclipse behind the message: the ring dims as if the light were cut off. */}
			<motion.div
				aria-hidden="true"
				className="absolute size-[420px] rounded-full"
				style={{ boxShadow: "0 0 0 1px color-mix(in oklab, var(--color-danger) 30%, transparent), 0 0 120px -20px color-mix(in oklab, var(--color-danger) 35%, transparent)" }}
				initial={{ scale: 0.7, opacity: 0 }}
				animate={{ scale: 1, opacity: [0, 0.9, 0.5] }}
				transition={{ duration: 1.6, ease: [0.16, 1, 0.3, 1] }}
			/>
			<motion.div aria-hidden="true" className="absolute size-[400px] rounded-full bg-void" initial={{ x: -60, y: 30 }} animate={{ x: 18, y: -10 }} transition={{ duration: 2.2, ease: [0.16, 1, 0.3, 1] }} />
			<motion.div
				role="alert"
				className="relative max-w-md px-6 text-center"
				initial="hidden"
				animate="show"
				variants={{ hidden: {}, show: { transition: { staggerChildren: 0.07, delayChildren: 0.15 } } }}
			>
				{[
					<ShieldAlert key="i" size={26} strokeWidth={1.5} className="mx-auto text-danger" />,
					<h2 key="t" className="mt-4 text-[length:calc(17px*var(--text,1))] font-medium text-corona">{title}</h2>,
					<p key="d" className="mt-2 text-[length:calc(13px*var(--text,1))] leading-relaxed text-silver">{detail}</p>,
					<div key="a" className="mt-5 flex flex-wrap justify-center gap-2">
						<button onClick={onRetry} className="inline-flex items-center gap-2 rounded-[var(--radius-sm)] bg-corona px-3.5 py-1.5 text-[length:calc(13px*var(--text,1))] font-medium text-void transition-transform hover:bg-white active:scale-95">
							<RotateCw size={14} /> Try again
						</button>
						<button onClick={() => useStore.getState().setUI({ panel: "help" })} className="inline-flex items-center gap-2 rounded-[var(--radius-sm)] px-3.5 py-1.5 text-[length:calc(13px*var(--text,1))] text-silver hairline transition-colors hover:text-corona">
							Run connection check
						</button>
						{onDirect && (
							<button onClick={onDirect} className="inline-flex items-center gap-2 rounded-[var(--radius-sm)] px-3.5 py-1.5 text-[length:calc(13px*var(--text,1))] text-silver hairline transition-colors hover:text-corona">
								<ExternalLink size={13} /> Open directly
							</button>
						)}
					</div>,
				].map((el, i) => (
					<motion.div key={i} variants={{ hidden: { opacity: 0, y: 8, filter: "blur(4px)" }, show: { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.5, ease: [0.16, 1, 0.3, 1] } } }}>
						{el}
					</motion.div>
				))}
			</motion.div>
		</motion.div>
	);
}

function SuspendedView({ tab, box }: { tab: Tab; box?: CSSProperties }) {
	return (
		<div className={`absolute grid place-items-center bg-void ${box ? "" : "inset-0"}`} style={box}>
			<div className="text-center text-[length:calc(13px*var(--text,1))] text-silver">
				<Moon size={22} strokeWidth={1.5} className="mx-auto text-mute" />
				<p className="mt-3">This tab was suspended to save memory.</p>
				<button className="mt-3 text-corona underline-offset-4 hover:underline" onClick={() => useStore.getState().activate(tab.id)}>
					Reload {hostOf(tab.url)}
				</button>
			</div>
		</div>
	);
}

/** `box` places the tab in split view; without it the tab fills the content area. */
export const TabView = memo(function TabView({ tab, active, box }: { tab: Tab; active: boolean; box?: CSSProperties }) {
	if (tab.url === HOME) return null;
	if (tab.suspended) return active ? <SuspendedView tab={tab} box={box} /> : null;
	return <ProxyTab tab={tab} active={active} box={box} />;
});

const FALLBACK: SearchEngineId[] = ["bing", "duckduckgo", "brave", "startpage", "google"];

/** Offered when a search engine answered with a bot check instead of results. */
function SearchBlocked({ engine, onPick }: { engine: SearchEngineId; onPick: (e: SearchEngineId) => void }) {
	return (
		<motion.div
			role="alert"
			initial={{ y: -16, opacity: 0 }}
			animate={{ y: 0, opacity: 1 }}
			exit={{ y: -16, opacity: 0 }}
			className="absolute inset-x-0 top-0 z-10 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-umbra/95 px-4 py-2.5 text-[length:calc(12.5px*var(--text,1))] text-silver backdrop-blur"
		>
			<span className="mr-auto">
				{SEARCH_ENGINES[engine].name} showed a bot check instead of results. It often does this for traffic from shared servers. Run the same search with:
			</span>
			{FALLBACK.filter((e) => e !== engine).map((e) => (
				<button key={e} onClick={() => onPick(e)} className="h-7 rounded-[calc(8px*var(--corner,1))] px-2.5 text-corona hairline hover:bg-umbra-2">
					{SEARCH_ENGINES[e].name}
				</button>
			))}
		</motion.div>
	);
}

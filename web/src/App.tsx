import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useStore } from "./state/store";
import { HOME } from "./lib/url";
import { TabBar, AddressBar, BookmarksBar, FindBar } from "./browser/Toolbar";
import { TabSidebar } from "./browser/Tabs";
import { TabView } from "./browser/TabView";
import { Reader } from "./browser/Reader";
import { getFrame } from "./browser/frames";
import { Omnibox } from "./browser/Omnibox";
import { installSpotlight, spring } from "./lib/motion";
import { installDownloads } from "./lib/downloads";
import { Home } from "./home/Home";
import { Toaster, toast } from "./components/ui/toast";
import { MenuHost } from "./components/ui/primitives";
import { CommandPalette } from "./components/CommandPalette";
import { CursorTrail } from "./components/CursorTrail";
import { handleKey, cycleTab } from "./browser/actions";
import { startStatusPolling, useStatus } from "./lib/status";
import { startRelayMonitor } from "./lib/relays";
import { endPrivateSession, startEngine } from "./proxy/engine";
import type { Tab } from "./state/store";
import { lowEndDevice, prefersReducedMotion } from "./lib/perf";
import { installSounds } from "./lib/sounds";
import { useTimerAlarm } from "./home/widgetState";
import { Onboarding } from "./components/Onboarding";

const Intro = lazy(() => import("./intro/Intro").then((m) => ({ default: m.Intro })));
const SettingsPanel = lazy(() => import("./panels/Settings").then((m) => ({ default: m.SettingsPanel })));
const Panels = lazy(() => import("./panels"));

const PALETTE_VARS = { void: "--color-void", umbra: "--color-umbra", umbra2: "--color-umbra-2", penumbra: "--color-penumbra", line: "--color-line", mute: "--color-mute", silver: "--color-silver", corona: "--color-corona" } as const;

function useApplySettings() {
	const st = useStore((s) => s.settings);
	useEffect(() => installSpotlight(), []);
	useEffect(() => installDownloads(), []);
	useEffect(() => installSounds(), []);
	useTimerAlarm();
	useEffect(() => {
		const html = document.documentElement;
		for (const [k, v] of Object.entries(PALETTE_VARS)) html.style.setProperty(v, st.palette[k as keyof typeof PALETTE_VARS]);
		html.dataset.density = st.density;
		html.dataset.font = st.font;
		html.dataset.hover = st.hoverEffects;
		html.dataset.toolbar = st.toolbarStyle;
		if (st.light) html.dataset.light = "";
		else delete html.dataset.light;
		html.style.setProperty("--ui-scale", String(st.uiScale));
		html.style.setProperty("--text", String(st.textScale));
		const high = st.contrast === "high" || (st.contrast === "system" && matchMedia("(prefers-contrast: more)").matches);
		html.dataset.contrast = high ? "high" : "normal";
		// High contrast: secondary text as bright as body text, and lines as visible as muted text were.
		if (high) {
			html.style.setProperty("--color-mute", st.palette.silver);
			html.style.setProperty("--color-line", st.palette.mute);
		}
		const saveData = !!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
		html.dataset.saver = String(st.dataSaver === "on" || (st.dataSaver === "auto" && saveData));
		html.style.setProperty("--accent-a", st.accentA);
		html.style.setProperty("--accent-b", st.accentB);
		html.style.setProperty("--corner", String(st.corner));
		html.style.setProperty("--glass-blur", `${st.glass.blur}px`);
		html.style.setProperty("--glass-tint", String(st.glass.tint));
		const lite = st.lite === "on" || (st.lite === "auto" && lowEndDevice());
		html.dataset.lite = String(lite);
		html.dataset.surface = lite || high ? "solid" : st.surface;
		// Lite mode also means minimal motion: animation is a large share of the work on weak devices.
		const reduce = lite || st.reducedMotion === "on" || (st.reducedMotion === "system" && prefersReducedMotion());
		html.dataset.reducedMotion = String(reduce);
		document.querySelector('meta[name="theme-color"]')?.setAttribute("content", st.palette.void);
	}, [st]);
}

/** Clicking into a proxied page doesn't bubble to us; the window blurs and the iframe gets focus instead. */
function useFramePaneFocus(ids: string[] | null) {
	useEffect(() => {
		if (!ids) return;
		const onBlur = () =>
			setTimeout(() => {
				const el = document.activeElement;
				const id = ids.find((x) => getFrame(x)?.el === el);
				if (id && id !== useStore.getState().activeId) useStore.getState().activate(id);
			});
		addEventListener("blur", onBlur);
		return () => removeEventListener("blur", onBlur);
	}, [ids?.join()]); // eslint-disable-line react-hooks/exhaustive-deps
}

function SplitHome({ tab, box }: { tab: Tab; box: React.CSSProperties }) {
	const active = useStore((s) => s.activeId === tab.id);
	return (
		<div className="absolute grid place-items-center bg-void p-6" style={box} onPointerDown={() => !active && useStore.getState().activate(tab.id)}>
			<div className="w-full max-w-[440px] text-center">
				<p className="mb-4 text-[length:calc(13px*var(--text,1))] text-silver">Open a site in this half</p>
				{active ? <Omnibox value="" variant="hero" /> : <p className="text-[length:calc(12px*var(--text,1))] text-mute">Click here, then search or enter a URL.</p>}
			</div>
		</div>
	);
}

function SplitDivider({ ratio, onChange }: { ratio: number; onChange: (r: number) => void }) {
	const ref = useRef<HTMLDivElement>(null);
	const [drag, setDrag] = useState(false);
	return (
		<div
			ref={ref}
			role="separator"
			aria-orientation="vertical"
			aria-valuenow={Math.round(ratio * 100)}
			aria-valuemin={20}
			aria-valuemax={80}
			aria-label="Resize split view"
			tabIndex={0}
			onKeyDown={(e) => {
				if (e.key === "ArrowLeft") onChange(Math.max(0.2, ratio - 0.05));
				if (e.key === "ArrowRight") onChange(Math.min(0.8, ratio + 0.05));
			}}
			onPointerDown={(e) => {
				const box = ref.current!.parentElement!.getBoundingClientRect();
				(e.target as HTMLElement).setPointerCapture(e.pointerId);
				setDrag(true);
				const move = (ev: PointerEvent) => onChange(Math.min(0.8, Math.max(0.2, (ev.clientX - box.left) / box.width)));
				const up = () => {
					setDrag(false);
					removeEventListener("pointermove", move);
					removeEventListener("pointerup", up);
				};
				addEventListener("pointermove", move);
				addEventListener("pointerup", up);
			}}
			className="group absolute bottom-0 top-0 z-10 w-3 -translate-x-1/2 cursor-col-resize"
			style={{ left: `${ratio * 100}%` }}
		>
			<span className={`absolute inset-y-0 left-1/2 w-px -translate-x-1/2 transition-colors ${drag ? "bg-silver" : "bg-line group-hover:bg-mute"}`} />
			<span className={`absolute left-1/2 top-1/2 h-10 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full transition-all ${drag ? "h-14 bg-corona" : "bg-mute group-hover:bg-silver"}`} />
			{/* While dragging, a shield keeps the iframes from eating pointer events. */}
			{drag && <span className="fixed inset-0 cursor-col-resize" />}
		</div>
	);
}

function useTabSuspension() {
	useEffect(() => {
		const t = setInterval(() => {
			const { tabs, activeId, settings, updateTab } = useStore.getState();
			if (!settings.suspendAfterMin) return;
			const cutoff = Date.now() - settings.suspendAfterMin * 60_000;
			for (const tab of tabs) {
				if (tab.id !== activeId && !tab.suspended && !tab.pinned && tab.url !== HOME && tab.lastActive < cutoff) updateTab(tab.id, { suspended: true });
			}
		}, 30_000);
		return () => clearInterval(t);
	}, []);
}

function useReconnectNotices() {
	useEffect(() => {
		startStatusPolling();
		startRelayMonitor();
		let wasOnline: boolean | null = null;
		return useStatus.subscribe((s) => {
			if (!s.checked) return;
			if (wasOnline === true && !s.online) toast("Lost connection to the Shirasaya server. Reconnecting…", { kind: "error", ttl: 0 });
			if (wasOnline === false && s.online) toast("Reconnected to the Shirasaya server", { kind: "success" });
			if (s.restarted) {
				toast("The server restarted. Reload tabs if pages stop responding.");
				useStatus.setState({ restarted: false });
			}
			wasOnline = s.online;
		});
	}, []);
}

function useServiceWorkerUpdates() {
	useEffect(() => {
		navigator.serviceWorker?.getRegistration("/").then((reg) => {
			if (!reg) return;
			reg.addEventListener("updatefound", () => {
				const nw = reg.installing;
				nw?.addEventListener("statechange", () => {
					if (nw.state === "installed" && navigator.serviceWorker.controller) toast("A Shirasaya update is ready", { ttl: 0, action: { label: "Reload", run: () => location.reload() } });
				});
			});
			setInterval(() => reg.update().catch(() => {}), 60 * 60_000);
		});
	}, []);
}

/** Swipe left/right on the toolbar to switch tabs (touch screens). */
function useSwipe(ref: React.RefObject<HTMLElement | null>) {
	useEffect(() => {
		const el = ref.current;
		if (!el) return;
		let x0 = 0;
		let y0 = 0;
		const start = (e: TouchEvent) => {
			x0 = e.touches[0].clientX;
			y0 = e.touches[0].clientY;
		};
		const end = (e: TouchEvent) => {
			const dx = e.changedTouches[0].clientX - x0;
			const dy = e.changedTouches[0].clientY - y0;
			if (Math.abs(dx) > 70 && Math.abs(dy) < 40 && !(e.target as HTMLElement).closest("input")) cycleTab(dx < 0 ? 1 : -1);
		};
		el.addEventListener("touchstart", start, { passive: true });
		el.addEventListener("touchend", end, { passive: true });
		return () => {
			el.removeEventListener("touchstart", start);
			el.removeEventListener("touchend", end);
		};
	}, [ref]);
}

export default function App() {
	useApplySettings();
	useTabSuspension();
	useReconnectNotices();
	useServiceWorkerUpdates();
	const tabs = useStore((s) => s.tabs);
	const activeId = useStore((s) => s.activeId);
	const panel = useStore((s) => s.panel);
	const setUI = useStore((s) => s.setUI);
	const toolbarHidden = useStore((s) => s.toolbarHidden);
	const st = useStore((s) => s.settings);
	const active = tabs.find((t) => t.id === activeId) || tabs[0];
	const chromeRef = useRef<HTMLDivElement>(null);
	useSwipe(chromeRef);
	const split = useStore((s) => s.split);
	const setSplit = useStore((s) => s.setSplit);
	const splitOn = !!split && (activeId === split.a || activeId === split.b) && tabs.some((t) => t.id === split.a) && tabs.some((t) => t.id === split.b);
	useFramePaneFocus(splitOn ? [split!.a, split!.b] : null);

	// Read before the settings effect has run, so check Lite mode directly too: weak devices skip the intro.
	const reduce = document.documentElement.dataset.reducedMotion === "true" || prefersReducedMotion() || st.lite === "on" || (st.lite === "auto" && lowEndDevice());
	const [showIntro, setShowIntro] = useState(() => !reduce && (st.intro === "always" || (st.intro === "first" && !st.introSeen)));
	const [introDone, setIntroDone] = useState(!showIntro);
	const [peek, setPeek] = useState(false);

	useEffect(() => {
		const k = (e: KeyboardEvent) => handleKey(e);
		addEventListener("keydown", k, true);
		// Warm up the proxy in the background so the first page loads faster. Never blocks the UI.
		const idle = (window as Window & { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback || ((cb: () => void) => setTimeout(cb, 800));
		idle(() => startEngine().catch(() => {}));
		// Links escaped from proxied pages come back as ?open=<url>.
		const open = new URLSearchParams(location.search).get("open");
		if (open && /^https?:\/\//.test(open)) {
			history.replaceState(null, "", "/");
			useStore.getState().newTab(open);
		}
		const s = useStore.getState();
		idle(() => import("./lib/backup").then((m) => m.maybeBackup()));
		const restored = s.tabs.filter((t) => t.url !== HOME).length;
		if (s.settings.startup === "restore" && restored > 0) toast(`Restored ${restored} tab${restored === 1 ? "" : "s"} from your last session`);
		if (s.settings.lastVersion && s.settings.lastVersion !== __APP_VERSION__) toast(`Shirasaya was updated to ${__APP_VERSION__}`, { kind: "success" });
		s.setSettings({ lastVersion: __APP_VERSION__ });
		const fs = () => setUI({ fullscreen: !!document.fullscreenElement });
		document.addEventListener("fullscreenchange", fs);
		const confirmClose = (e: BeforeUnloadEvent) => {
			const st = useStore.getState();
			if (st.settings.confirmCloseMany && st.tabs.filter((t) => t.url !== HOME).length > 5) e.preventDefault();
		};
		addEventListener("beforeunload", confirmClose);
		return () => {
			removeEventListener("keydown", k, true);
			document.removeEventListener("fullscreenchange", fs);
			removeEventListener("beforeunload", confirmClose);
		};
	}, [setUI]);

	// End the private session (drop its cookie jar) once the last private tab closes.
	const hasPrivate = tabs.some((t) => t.private);
	const hadPrivate = useRef(false);
	useEffect(() => {
		if (hadPrivate.current && !hasPrivate) {
			endPrivateSession();
			toast("Private session ended. Its cookies were discarded.");
		}
		hadPrivate.current = hasPrivate;
	}, [hasPrivate]);

	useEffect(() => {
		document.title = active.url === HOME ? "Shirasaya" : `${active.title} · Shirasaya`;
	}, [active.url, active.title]);

	const onHome = active.url === HOME && !splitOn;
	const immersive = useStore((s) => s.immersive) && onHome;
	const chromeVisible = (!toolbarHidden || peek) && !immersive;
	const boxFor = (id: string): React.CSSProperties | undefined => {
		if (!splitOn) return undefined;
		const left = id === split!.a;
		const r = split!.ratio;
		return left ? { left: 0, top: 0, bottom: 0, width: `calc(${r * 100}% - 1px)` } : { top: 0, bottom: 0, right: 0, width: `calc(${(1 - r) * 100}% - 1px)` };
	};

	return (
		<MotionConfig reducedMotion={reduce ? "always" : "never"} transition={{ duration: 0.25 * st.motionIntensity }}>
			<div className="flex h-full w-full">
				<AnimatePresence initial={false}>{st.verticalTabs && chromeVisible && <TabSidebar />}</AnimatePresence>
				<div className="relative flex min-w-0 flex-1 flex-col">
					{/* Home sits under the tab bar so its scene shows through, as in the 2.0 design. */}
					<Home visible={onHome} isPrivate={active.private} introDone={introDone} />
					{toolbarHidden && <div className="absolute inset-x-0 top-0 z-40 h-2" onPointerEnter={() => setPeek(true)} aria-hidden="true" />}
					<AnimatePresence initial={false}>
						{chromeVisible && (
							<motion.header
								ref={chromeRef}
								initial={{ height: 0, opacity: 0 }}
								// Hidden while the intro plays over the live scene, then fades in with the home page.
								animate={{ height: "auto", opacity: introDone ? 1 : 0 }}
								exit={{ height: 0, opacity: 0 }}
								transition={{ type: "spring", stiffness: 400, damping: 40 }}
								onPointerLeave={() => setPeek(false)}
								className={`relative z-30 shrink-0 transition-[background-color,border-color] duration-500 ${
									onHome ? "border-b border-transparent bg-transparent" : `lg border-b border-line ${st.toolbarStyle === "glass" ? "bg-umbra/80 backdrop-blur-xl" : "bg-umbra"}`
								} ${toolbarHidden ? "absolute inset-x-0 top-0 shadow-2xl" : ""} ${active.private && !onHome ? "shadow-[inset_0_-1px_0_0_var(--color-private)]" : ""}`}
							>
								<TabBar />
								<AnimatePresence initial={false}>
									{!onHome && (
										<motion.div key="addr" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={spring.layout} className="overflow-hidden">
											<AddressBar />
										</motion.div>
									)}
								</AnimatePresence>
								{st.showBookmarksBar && !onHome && <BookmarksBar />}
							</motion.header>
						)}
					</AnimatePresence>
					<main className={`relative min-h-0 flex-1 overflow-hidden ${onHome ? "pointer-events-none" : ""}`}>
						{tabs.map((t) => {
							const inSplit = splitOn && (t.id === split!.a || t.id === split!.b);
							if (inSplit && t.url === HOME) return <SplitHome key={t.id} tab={t} box={boxFor(t.id)!} />;
							return <TabView key={t.id} tab={t} active={inSplit || t.id === activeId} box={inSplit ? boxFor(t.id) : undefined} />;
						})}
						{splitOn && (
							<>
								<SplitDivider ratio={split!.ratio} onChange={(ratio) => setSplit({ ...split!, ratio })} />
								{/* The focused half gets a quiet outline so the address bar's target is clear. */}
								<motion.div layout transition={spring.layout} className="pointer-events-none absolute z-[5] rounded-[calc(2px*var(--corner,1))] shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-silver)_35%,transparent)]" style={boxFor(activeId)} />
							</>
						)}
						<AnimatePresence>{!onHome && <Reader key="reader" />}</AnimatePresence>
						<FindBar />
					</main>
				</div>
			</div>
			<Suspense fallback={null}>
				<SettingsPanel open={panel === "settings"} onClose={() => setUI({ panel: null })} />
				<Panels panel={panel} onClose={() => setUI({ panel: null })} />
			</Suspense>
			<CommandPalette />
			<MenuHost />
			<Toaster />
			<CursorTrail />
			{introDone && !showIntro && !st.onboarded && <Onboarding />}
			{showIntro && (
				<Suspense fallback={<div className="fixed inset-0 z-[200] bg-void" />}>
					<Intro
						// The first visit gets the full sequence; later ones follow the setting.
						short={!!st.introSeen && st.introStyle === "short"}
						onReveal={() => setIntroDone(true)}
						onDone={() => {
							setShowIntro(false);
							useStore.getState().setSettings({ introSeen: true });
						}}
					/>
				</Suspense>
			)}
		</MotionConfig>
	);
}

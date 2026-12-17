// The new-tab page: a live scene, the wordmark, search, quick access, connection status and Customize.
// Entrance choreography (after the intro): wordmark (its own GSAP timeline) → search → shortcuts →
// collections → corner controls, each on the shared expo curve so they read as one movement.
import { ENVIRONMENTS, HOLE_STEPS, isHoleEnv } from "../scenes/environments";
import { dataSaverOn } from "../lib/perf";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { EyeOff, SlidersHorizontal, Scan, LayoutDashboard } from "lucide-react";
import { WidgetBoard } from "./Widgets";
import { useWidgets } from "./widgetState";
import { useStore, GRAPHICS_PRESETS, PRESET_ORDER, type Settings, type SceneBase } from "../state/store";
import { Wordmark } from "./Wordmark";
import { Omnibox } from "../browser/Omnibox";
import { Dock } from "./Dock";
import { VideoWallpaper, ImageWallpaper } from "./VideoWallpaper";
import { useWallpapers } from "../lib/wallpapers";
import { ease, rise, spring, stagger } from "../lib/motion";
import { useServerStatus } from "../lib/status";
import { softwareGL, webglSupported } from "../lib/perf";
import { engineState, onEngineState } from "../proxy/engine";
import { toast } from "../components/ui/toast";

const SceneCanvas = lazy(() => import("../scenes/Scenes"));

/** Resolves the active scene and its look from settings (preset scenes follow the theme accents). */
/** Celestial: the black hole renderer with no hole, just its procedural sky drifting past. */
const CELESTIAL = {
	...ENVIRONMENTS.void.s,
	lensing: 0,
	disk: 0,
	bloom: 0,
	particles: 0,
	tilt: 12,
	starTint: "#8e9bc4",
};

/** The hole sits behind the wordmark, a little above the middle of the screen. */
const holeFocus: [number, number] = [0.5, 0.36];

export function sceneParams(st: Settings) {
	if (st.scene === "custom")
		return {
			base: st.sceneCustom.base,
			colorA: st.sceneCustom.colorA,
			colorB: st.sceneCustom.colorB,
			particles: st.sceneCustom.particles * st.graphics.particles,
			speed: st.sceneCustom.speed,
			glow: st.sceneCustom.glow,
			stars: st.sceneCustom.stars,
		};
	const base = (st.scene === "image" ? "minimal" : st.scene) as SceneBase;
	return {
		base,
		colorA: st.accentA,
		colorB: st.accentB,
		particles: st.graphics.particles,
		speed: 1,
		glow: 1,
		stars: 0.7,
	};
}

function useDocHidden() {
	const [hidden, setHidden] = useState(document.hidden);
	useEffect(() => {
		const v = () => setHidden(document.hidden);
		document.addEventListener("visibilitychange", v);
		return () => document.removeEventListener("visibilitychange", v);
	}, []);
	return hidden;
}

/** Minimal scene: no WebGL. A breathing ring of light and soft gradients, all CSS. */
function MinimalScene() {
	return (
		<div className="grain absolute inset-0">
			<div className="absolute inset-0 bg-[radial-gradient(70%_50%_at_50%_110%,color-mix(in_oklab,var(--accent-a)_16%,transparent),transparent_70%),radial-gradient(40%_30%_at_50%_35%,color-mix(in_oklab,var(--accent-b)_7%,transparent),transparent_70%)]" />
			<motion.div
				className="absolute left-1/2 top-[37%] size-[min(70vw,560px)] -translate-x-1/2 -translate-y-1/2 rounded-full"
				style={{
					boxShadow: "inset 0 0 0 1px color-mix(in oklab, var(--accent-b) 10%, transparent), 0 0 120px -40px color-mix(in oklab, var(--accent-a) 30%, transparent)",
				}}
				animate={{ scale: [1, 1.035, 1], opacity: [0.6, 1, 0.6] }}
				transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
			/>
		</div>
	);
}

export function SceneHost({ visible }: { visible: boolean }) {
	const st = useStore((s) => s.settings);
	const setSettings = useStore((s) => s.setSettings);
	const hidden = useDocHidden();
	const slow = useRef(0);
	const p = sceneParams(st);
	const reduce = document.documentElement.dataset.reducedMotion === "true";
	const gl = webglSupported();
	const lite = document.documentElement.dataset.lite === "true";
	const useGl = gl && !lite && p.base !== "minimal" && st.graphics.preset !== "ultra-performance";
	// If frames stay slow even at the lowest render scale, step the preset down one level.
	const onFps = (fps: number) => {
		if (!st.graphics.autoAdapt) return;
		// Only while the page is visible: background tabs are throttled and would read as slow.
		slow.current = fps < 34 && !document.hidden && document.hasFocus() ? slow.current + 1 : 0;
		if (slow.current < 5) return;
		slow.current = 0;
		const i = PRESET_ORDER.indexOf(st.graphics.preset as (typeof PRESET_ORDER)[number]);
		// Never below Performance automatically: Ultra performance (no scenes at all) is the user's call.
		if (i > 1) {
			const next = PRESET_ORDER[i - 1];
			setSettings({ graphics: { ...GRAPHICS_PRESETS[next] } });
			toast(`Graphics lowered to ${next} because frames were slow. Change it in Settings, Performance.`);
		} else if (st.lite === "auto") {
			// Still slow at the lowest automatic preset: this device needs Lite mode.
			setSettings({ lite: "on" });
			toast("Lite mode turned on because frames stayed slow. Change it in Settings, Performance.");
		}
	};
	// Compiling the scene's shader can block the main thread (badly on software GPUs), so start it once
	// the page is idle: the first click or shortcut after load must never be dropped.
	const [idle, setIdle] = useState(false);
	useEffect(() => {
		if (typeof requestIdleCallback === "function") {
			const id = requestIdleCallback(() => setIdle(true), { timeout: 700 });
			return () => cancelIdleCallback(id);
		}
		const t = setTimeout(() => setIdle(true), 200);
		return () => clearTimeout(t);
	}, []);
	const key = st.scene === "image" ? "image" : useGl && idle ? `${p.base}` : useGl ? "waiting" : "minimal";
	return (
		<div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
			<AnimatePresence initial={false}>
				<motion.div
					key={key}
					className="absolute inset-0"
					initial={{ opacity: 0, scale: 1.06, filter: "blur(10px)" }}
					animate={{
						opacity: 1,
						scale: 1,
						filter: "blur(0px)",
						transition: { duration: 1.4, ease: ease.cinematic },
					}}
					exit={{
						opacity: 0,
						scale: 0.98,
						filter: "blur(6px)",
						transition: { duration: 0.7, ease: ease.inOut },
					}}
				>
					{key === "image" && st.backgroundImage ? (
						<div
							className="absolute inset-0 bg-cover bg-center"
							style={{
								backgroundImage: `url("${st.backgroundImage.replace(/["\\\n]/g, "")}")`,
							}}
						>
							<div className="absolute inset-0 bg-void/45" />
						</div>
					) : key === "waiting" ? null : key === "minimal" ? (
						<MinimalScene />
					) : (
						<Suspense fallback={null}>
							<SceneCanvas
								scene={p.base}
								colorA={p.colorA}
								colorB={p.colorB}
								particles={p.particles}
								speed={p.speed * st.motionIntensity}
								glow={p.glow}
								stars={p.stars}
								quality={st.graphics.globeQuality}
								dpr={st.graphics.dpr}
								paused={!visible || hidden}
								staticFrame={reduce || (isHoleEnv(p.base) && softwareGL())}
								onFps={onFps}
								blackhole={
									isHoleEnv(p.base)
										? {
												...st.blackhole,
												steps: softwareGL() ? HOLE_STEPS.low : HOLE_STEPS[st.graphics.globeQuality],
												focus: holeFocus,
												particles: st.blackhole.particles * Math.min(1, st.graphics.particles / 0.6),
											}
										: p.base === "celestial"
											? {
													...CELESTIAL,
													diskA: p.colorB,
													diskB: p.colorA,
													speed: p.speed,
													stars: 2.2 + p.stars,
													steps: 0,
													focus: holeFocus,
												}
											: undefined
								}
							/>
						</Suspense>
					)}
				</motion.div>
			</AnimatePresence>
			{/* Keep the top quiet so the toolbar and wordmark always read. */}
			<div className="absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-void/80 to-transparent" />
		</div>
	);
}

/** The wallpaper if one is chosen and available, otherwise the generated scene. */
function Backdrop({ visible }: { visible: boolean }) {
	const fx = useStore((s) => s.settings.wallpaper);
	const { list, loaded, load } = useWallpapers();
	const hidden = useDocHidden();
	useEffect(() => {
		if (!loaded) void load();
	}, [loaded, load]);
	const [failed, setFailed] = useState("");
	const still = document.documentElement.dataset.reducedMotion === "true" || fx.still || dataSaverOn();
	// The default wallpaper is only on machines that have the file; older installs may still have Gargantua.
	const wp = fx.id === "scene" ? undefined : (list.find((w) => w.id === fx.id) ?? (fx.id === "shirasaya" ? list.find((w) => w.id === "gargantua") : undefined));
	if (fx.id !== "scene" && !loaded) return <div className="absolute inset-0 bg-void" />;
	if (!wp || (failed === wp.id && !wp.poster)) return <SceneHost visible={visible} />;
	// A still is cheaper than any video: use it when motion is off or the video can't play here.
	const asStill = wp.kind === "video" && wp.poster && (still || failed === wp.id);
	return (
		<div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
			<AnimatePresence initial={false}>
				<motion.div
					key={wp.id}
					className="absolute inset-0"
					initial={{ opacity: 0 }}
					animate={{
						opacity: 1,
						transition: { duration: 1.2, ease: ease.inOut },
					}}
					exit={{ opacity: 0, transition: { duration: 0.9 } }}
				>
					{asStill ? <ImageWallpaper wp={{ ...wp, url: wp.poster! }} fx={fx} /> : wp.kind === "video" ? <VideoWallpaper wp={wp} fx={fx} paused={!visible || hidden} still={still} onFail={() => setFailed(wp.id)} /> : <ImageWallpaper wp={wp} fx={fx} />}
				</motion.div>
			</AnimatePresence>
			{/* Legibility on any wallpaper: darken the top for the toolbar, the bottom for the dock, and the
			    text column (left on wide screens, centre on narrow ones). Invisible on dark wallpapers. */}
			<div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(0,0,0,0.65),transparent_22%,transparent_62%,rgba(0,0,0,0.7))]" />
			<div className="home-scrim absolute inset-0" />
		</div>
	);
}

function Status() {
	const server = useServerStatus();
	const [eng, setEng] = useState(engineState().state);
	useEffect(() => {
		const off = onEngineState(setEng);
		return () => void off();
	}, []);
	const state = !server.checked ? "checking" : server.online ? (eng === "error" ? "engine" : "online") : "offline";
	const label = {
		checking: "Connecting",
		online: "Connected",
		offline: "Disconnected",
		engine: window.isSecureContext ? "Proxy failed to start" : "Needs an HTTPS address",
	}[state];
	const color = {
		checking: "bg-mute",
		online: "bg-ok",
		offline: "bg-danger",
		engine: "bg-warn",
	}[state];
	return (
		<button
			onClick={() => useStore.getState().setUI({ panel: "help" })}
			className="legible group flex items-center gap-2 rounded-[calc(10px*var(--corner,1))] px-2.5 py-1.5 text-[length:calc(12.5px*var(--text,1))] text-silver transition-colors hover:bg-umbra-2/80 hover:text-corona"
			aria-label={`${label}. Open connection help`}
		>
			<span className="relative grid size-2 place-items-center">
				{state === "online" && <span className="absolute size-2 animate-ping rounded-full bg-ok opacity-40 [animation-duration:2.4s]" />}
				<span className={`relative size-1.5 rounded-full ${color}`} />
			</span>
			<AnimatePresence mode="wait" initial={false}>
				<motion.span key={label} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.2 }}>
					{label}
				</motion.span>
			</AnimatePresence>
			{state === "online" && server.latency != null && <span className="tabular-nums text-mute opacity-0 transition-opacity group-hover:opacity-100">{server.latency} ms</span>}
		</button>
	);
}

/** Local time and date; updates on the minute. */
function Clock() {
	const [now, setNow] = useState(() => new Date());
	useEffect(() => {
		let t = setTimeout(
			function tick() {
				setNow(new Date());
				t = setTimeout(tick, 60_000 - (Date.now() % 60_000));
			},
			60_000 - (Date.now() % 60_000),
		);
		return () => clearTimeout(t);
	}, []);
	return (
		<time dateTime={now.toISOString()} className="legible hidden items-baseline gap-2 px-2.5 py-1.5 text-[length:calc(12.5px*var(--text,1))] text-silver sm:flex">
			<span className="tabular-nums text-corona">{now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span>
			<span className="text-mute">{now.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" })}</span>
		</time>
	);
}

/** While immersive view is on, the next click, tap or key brings the interface back. */
function useImmersiveExit(on: boolean) {
	useEffect(() => {
		if (!on) return;
		const off = () => useStore.getState().setUI({ immersive: false });
		// Attach after this click finishes, or it would end immersive view straight away.
		const t = setTimeout(() => {
			addEventListener("pointerdown", off, { once: true });
			addEventListener("keydown", off, { once: true });
		});
		return () => {
			clearTimeout(t);
			removeEventListener("pointerdown", off);
			removeEventListener("keydown", off);
		};
	}, [on]);
}

function useWordmarkSize() {
	const calc = () => Math.round(Math.max(30, Math.min(64, innerWidth * 0.062)));
	const [size, setSize] = useState(calc);
	useEffect(() => {
		const r = () => setSize(calc());
		addEventListener("resize", r);
		return () => removeEventListener("resize", r);
	}, []);
	return size;
}

export function Home({ visible, isPrivate, introDone }: { visible: boolean; isPrivate: boolean; introDone: boolean }) {
	const st = useStore((s) => s.settings);
	const setUI = useStore((s) => s.setUI);
	const immersive = useStore((s) => s.immersive) && visible;
	useImmersiveExit(immersive);
	const widgetsOpen = useWidgets((s) => s.open);
	const setWidgets = useWidgets((s) => s.set);
	const size = useWordmarkSize();
	const play = introDone && visible;
	const show = introDone ? "show" : "hidden";
	const corner = useMemo(
		() => ({
			hidden: { opacity: 0, y: 8 },
			show: {
				opacity: 1,
				y: 0,
				transition: { duration: 0.8, ease: ease.out, delay: 0.9 },
			},
		}),
		[],
	);
	return (
		<div className={`absolute inset-0 overflow-hidden bg-void ${visible ? "" : "invisible"}`}>
			{/* The scene runs under the intro: the black hole intro is the scene itself, approached. */}
			<Backdrop visible={visible} />
			<div className={`relative h-full overflow-y-auto transition-opacity duration-700 ${immersive ? "pointer-events-none opacity-0" : ""}`} aria-hidden={immersive || undefined}>
				{/* Prima Lux composition: the singularity in both wallpapers sits right of centre, so the
				    wordmark and search hold a left column and leave it the space. Centred on narrow screens. */}
				<motion.div variants={stagger(0.1, 0.3)} initial="hidden" animate={show} className="flex min-h-full flex-col px-5 pb-16 pt-[86px] md:px-[7vw]">
					<div className="flex flex-1 flex-col items-center justify-center md:items-start md:pb-[4vh]">
						<motion.div
							variants={{
								hidden: { opacity: 0 },
								show: { opacity: 1, transition: { duration: 0.01 } },
							}}
							data-home-wordmark
						>
							<Wordmark play={play} size={size} className="justify-center md:justify-start" />
						</motion.div>
						{isPrivate && (
							<motion.p variants={rise} className="mt-4 flex max-w-[560px] items-start gap-2 text-center text-[length:calc(12.5px*var(--text,1))] leading-relaxed text-private md:text-left">
								<EyeOff size={13} className="mt-0.5 shrink-0" /> Private tab. History isn't saved and cookies are discarded when you close it. Websites, the server's host and your network can still see your activity.
							</motion.p>
						)}
						<motion.div variants={rise} className="relative z-20 mt-10 w-full max-w-[600px]">
							<Omnibox value="" variant="hero" />
						</motion.div>
					</div>
					{st.homeShowQuickAccess && (
						<motion.div variants={rise} className="mt-8 self-center">
							<Dock showRecent={st.homeShowRecent && !isPrivate} />
						</motion.div>
					)}
				</motion.div>
				<motion.div initial="hidden" animate={show} variants={corner} className="pointer-events-none fixed inset-x-0 bottom-0 flex items-end justify-between px-3 pb-3">
					<div className="pointer-events-auto flex items-center gap-1">
						{st.homeShowStatus && <Status />}
						<Clock />
					</div>
					<div className="pointer-events-auto flex items-center gap-2">
						<button
							onClick={() => setUI({ immersive: true })}
							aria-label="Immersive view: hide everything but the wallpaper"
							title="Immersive view. Click or press any key to come back."
							className="grid size-[34px] place-items-center lg rounded-[calc(10px*var(--corner,1))] bg-umbra/70 text-silver shadow-[inset_0_0_0_1px_var(--color-line)] backdrop-blur-md transition-colors hover:text-corona"
						>
							<Scan size={14} />
						</button>
						<button
							onClick={() => setWidgets({ open: !widgetsOpen })}
							aria-pressed={widgetsOpen}
							className={`flex h-[34px] items-center gap-2 lg rounded-[var(--radius-md)] bg-umbra/70 px-3 text-[length:calc(12.5px*var(--text,1))] font-medium shadow-[inset_0_0_0_1px_var(--color-line)] transition-colors hover:text-corona ${widgetsOpen ? "text-corona" : "text-silver"}`}
						>
							<LayoutDashboard size={13} /> Widgets
						</button>
						<motion.button
							onClick={() => setUI({ panel: "wallpapers" })}
							whileHover="hover"
							whileTap={{ scale: 0.95 }}
							transition={spring.snappy}
							className="spot ring-sweep pointer-events-auto flex items-center gap-2 lg rounded-[calc(10px*var(--corner,1))] bg-umbra/70 px-3 py-2 text-[length:calc(12.5px*var(--text,1))] font-medium text-silver shadow-[inset_0_0_0_1px_var(--color-line)] backdrop-blur-md transition-colors hover:text-corona"
						>
							<motion.span variants={{ hover: { rotate: 180 } }} transition={spring.soft} className="grid place-items-center">
								<SlidersHorizontal size={13} />
							</motion.span>
							Customize
						</motion.button>
					</div>
				</motion.div>
			</div>
			<WidgetBoard visible={visible && !immersive && introDone} />
		</div>
	);
}

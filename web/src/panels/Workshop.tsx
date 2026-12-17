// The Workshop: wallpapers and themes in one place. Browse, search, preview and favourite both;
// add your own images and videos and crop, trim, blur, dim and speed them; edit a theme's colours,
// font, corners, glass, cursor and sounds with a live preview; make a theme from any wallpaper; and
// share themes as a file or a code. Every change applies at once: the whole app is the preview.
import { AnimatePresence, motion } from "motion/react";
import { dataSaverOn } from "../lib/perf";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Palette, Copy, Download, Upload, Trash2, Save, Check, Star, Search, ImagePlus, Wand2, Share2, ClipboardPaste, Volume2, Orbit } from "lucide-react";
import { useStore, type Settings, type SoundProfile, type TrailMode, type WallpaperSettings } from "../state/store";
import { PRESET_THEMES, parseThemeCode, parseThemeFile, themeCode, themeFile, themeFromSettings, type Palette as Pal, type ThemeDef } from "../lib/themes";
import { useWallpapers, type Wallpaper } from "../lib/wallpapers";
import { themeFromWallpaper } from "../lib/autotheme";
import { playTap } from "../lib/sounds";
import { Segmented, Select, Sheet, Slider, Switch } from "../components/ui/primitives";
import { Logo } from "../components/ui/Logo";
import { VideoWallpaper, ImageWallpaper } from "../home/VideoWallpaper";
import { downloadFile } from "../lib/io";
import { toast } from "../components/ui/toast";
import { spring, stagger, tileIn } from "../lib/motion";

export type WorkshopTab = "wallpapers" | "themes";

const PAL_LABELS: [keyof Pal, string][] = [
	["void", "Background"],
	["umbra", "Surface"],
	["umbra2", "Raised surface"],
	["penumbra", "Selected"],
	["line", "Lines"],
	["mute", "Muted text"],
	["silver", "Text"],
	["corona", "Bright text"],
];
const TRAILS: { value: TrailMode; label: string }[] = [
	{ value: "off", label: "None" },
	{ value: "minimal", label: "Minimal" },
	{ value: "glow", label: "Glow" },
	{ value: "comet", label: "Comet" },
	{ value: "ribbon", label: "Ribbon" },
	{ value: "particles", label: "Particles" },
	{ value: "stardust", label: "Stardust" },
	{ value: "orbit", label: "Orbit" },
];
const SOUNDS: { value: SoundProfile; label: string }[] = [
	{ value: "off", label: "Off" },
	{ value: "soft", label: "Soft" },
	{ value: "glass", label: "Glass" },
	{ value: "wood", label: "Wood" },
];

const btn = "flex h-8 items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 text-[length:calc(12.5px*var(--text,1))] text-silver hairline transition-colors hover:bg-umbra-2 hover:text-corona disabled:opacity-40";
const label = "flex items-center justify-between gap-3 text-[length:calc(12px*var(--text,1))] text-silver";

function useFavorites() {
	const favs = useStore((s) => s.settings.favorites);
	const set = useStore((s) => s.setSettings);
	return {
		has: (key: string) => favs.includes(key),
		toggle: (key: string) => set({ favorites: favs.includes(key) ? favs.filter((f) => f !== key) : [...favs, key].slice(-200) }),
	};
}

function FavButton({ on, name, onToggle }: { on: boolean; name: string; onToggle: () => void }) {
	return (
		<button
			onClick={(e) => {
				e.stopPropagation();
				onToggle();
			}}
			aria-pressed={on}
			aria-label={on ? `Remove ${name} from favourites` : `Add ${name} to favourites`}
			title={on ? "Remove from favourites" : "Add to favourites"}
			className={`absolute right-1.5 top-1.5 z-[1] grid size-7 place-items-center rounded-full bg-black/55 backdrop-blur-sm transition-colors ${on ? "text-corona" : "text-silver/80 hover:text-corona"}`}
		>
			<Star size={13} fill={on ? "currentColor" : "none"} />
		</button>
	);
}

/** Search box and an All / Favourites filter, shared by both tabs. */
function Finder({ q, setQ, favOnly, setFavOnly, placeholder }: { q: string; setQ: (v: string) => void; favOnly: boolean; setFavOnly: (v: boolean) => void; placeholder: string }) {
	return (
		<div className="mb-4 flex flex-wrap items-center gap-2">
			<label className="flex h-9 min-w-[200px] flex-1 items-center gap-2 rounded-[var(--radius-sm)] bg-umbra-2 px-3 hairline focus-within:bg-penumbra">
				<Search size={14} className="text-mute" />
				<input value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} aria-label={placeholder} className="min-w-0 flex-1 bg-transparent text-[length:calc(13px*var(--text,1))] text-corona outline-none placeholder:text-mute" />
			</label>
			<Segmented<"all" | "fav">
				label="Show"
				value={favOnly ? "fav" : "all"}
				onChange={(v) => setFavOnly(v === "fav")}
				options={[
					{ value: "all", label: "All" },
					{ value: "fav", label: "Favourites" },
				]}
			/>
		</div>
	);
}

/* ---------------- Wallpapers ---------------- */

/** A card: the still (or a frame of the video), and on hover or focus the video itself plays, muted. */
function WallCard({ wp, active, fav, onPick, onFav }: { wp: Wallpaper; active: boolean; fav: boolean; onPick: () => void; onFav: () => void }) {
	const [hovered, setHot] = useState(false);
	// Data saver: show the still only; previews would download the video.
	const hot = hovered && !dataSaverOn();
	const src = wp.sources?.[0]?.url ?? wp.url;
	return (
		<motion.li variants={tileIn} layout className="relative list-none">
			<button
				onClick={onPick}
				onPointerEnter={() => setHot(true)}
				onPointerLeave={() => setHot(false)}
				onFocus={() => setHot(true)}
				onBlur={() => setHot(false)}
				aria-pressed={active}
				aria-label={`${wp.name}${wp.kind === "video" ? ", video" : ", image"}${wp.custom ? ", added by you" : ""}`}
				className={`group w-full overflow-hidden rounded-[var(--radius-md)] text-left transition-shadow ${active ? "shadow-[0_0_0_2px_var(--color-corona)]" : "shadow-[0_0_0_1px_var(--color-line)] hover:shadow-[0_0_0_1px_var(--color-mute)]"}`}
			>
				<div className="relative aspect-video overflow-hidden bg-void">
					{wp.kind === "image" ? (
						<img src={wp.url} alt="" loading="lazy" className="size-full object-cover" />
					) : wp.poster && !hot ? (
						<img src={wp.poster} alt="" loading="lazy" className="size-full object-cover" />
					) : (
						<video src={hot ? src : `${src}#t=3`} poster={wp.poster} muted playsInline loop autoPlay={hot} preload="metadata" className="size-full object-cover" />
					)}
					{active && (
						<motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={spring.bouncy} className="absolute left-2 top-2 grid size-5 place-items-center rounded-full bg-corona text-void">
							<Check size={11} strokeWidth={3} />
						</motion.span>
					)}
				</div>
				<div className="flex items-center justify-between gap-2 bg-umbra-2 px-3 py-2">
					<span className="truncate text-[length:calc(12.5px*var(--text,1))] font-medium text-corona">{wp.name}</span>
					<span className="shrink-0 text-[length:calc(11px*var(--text,1))] text-mute">{wp.custom ? "Yours" : wp.kind === "video" ? "Video" : "Image"}</span>
				</div>
			</button>
			<FavButton on={fav} name={wp.name} onToggle={onFav} />
		</motion.li>
	);
}

/** The current wallpaper with every adjustment applied, small: the live preview for the controls. */
function WallPreview({ wp, fx }: { wp: Wallpaper; fx: WallpaperSettings }) {
	return (
		<div className="relative aspect-video overflow-hidden rounded-[var(--radius-md)] bg-void hairline">
			{wp.kind === "video" ? <VideoWallpaper key={wp.id + fx.trimStart + fx.trimEnd} wp={wp} fx={fx} paused={false} still={fx.still} onFail={() => {}} /> : <ImageWallpaper wp={wp} fx={fx} />}
		</div>
	);
}

/** Reads a video's length, for the trim controls. */
function useDuration(wp: Wallpaper | undefined) {
	const [d, setD] = useState(0);
	useEffect(() => {
		setD(0);
		if (wp?.kind !== "video") return;
		const v = document.createElement("video");
		v.preload = "metadata";
		v.muted = true;
		v.src = wp.sources?.find((s) => v.canPlayType(s.type))?.url ?? wp.url;
		v.onloadedmetadata = () => setD(Number.isFinite(v.duration) ? v.duration : 0);
		return () => {
			v.removeAttribute("src");
			v.load();
		};
	}, [wp]);
	return d;
}

function Field({ name, children }: { name: string; children: ReactNode }) {
	return (
		<label className={label}>
			<span className="shrink-0">{name}</span>
			{children}
		</label>
	);
}

function WallpapersTab({ onThemeMade }: { onThemeMade: () => void }) {
	const fx = useStore((s) => s.settings.wallpaper);
	const set = useStore((s) => s.setSettings);
	const { list, loaded, load, add, remove } = useWallpapers();
	const fav = useFavorites();
	const [q, setQ] = useState("");
	const [favOnly, setFavOnly] = useState(false);
	const [busy, setBusy] = useState("");
	const input = useRef<HTMLInputElement>(null);
	useEffect(() => {
		if (!loaded) void load();
	}, [loaded, load]);
	const patch = (p: Partial<WallpaperSettings>) => set({ wallpaper: { ...useStore.getState().settings.wallpaper, ...p } });
	const current = list.find((w) => w.id === fx.id);
	const duration = useDuration(current);
	const shown = list.filter((w) => w.name.toLowerCase().includes(q.trim().toLowerCase()) && (!favOnly || fav.has(`wp:${w.id}`)));
	const sceneShown = "rendered black hole scene".includes(q.trim().toLowerCase()) && (!favOnly || fav.has("wp:scene"));
	// Picking a wallpaper starts it uncropped and untrimmed; its look (blur, dim, speed) carries over.
	const pick = (id: string) => patch({ id, posX: id === "shirasaya" ? 60 : 50, posY: 50, zoom: 1, trimStart: 0, trimEnd: 0 });

	const upload = async (f: File) => {
		setBusy("Adding…");
		try {
			pick(await add(f));
			toast(`${f.name} is your wallpaper. It's saved in this browser only; adjust it on the right.`, { kind: "success" });
		} catch (err) {
			toast(err instanceof Error ? err.message : "Couldn't save that file in this browser. Free up storage and try again.", { kind: "error" });
		} finally {
			setBusy("");
		}
	};
	const autoTheme = async () => {
		if (!current) return;
		setBusy("Reading colours…");
		try {
			const values = await themeFromWallpaper(current);
			set({ ...values, themeId: "unsaved" });
			toast(`Made a theme from ${current.name}. Save it in Themes to keep it.`, { kind: "success" });
			onThemeMade();
		} catch (e) {
			toast(`Couldn't read ${current.name}'s colours. ${(e as Error).message}`, { kind: "error" });
		} finally {
			setBusy("");
		}
	};

	return (
		<div className="grid min-h-full md:grid-cols-[1fr_320px]">
			<div className="p-5">
				<Finder q={q} setQ={setQ} favOnly={favOnly} setFavOnly={setFavOnly} placeholder="Search wallpapers" />
				<motion.ul variants={stagger(0.03)} initial="hidden" animate="show" className="grid grid-cols-2 gap-3 lg:grid-cols-3">
					{shown.map((w) => (
						<WallCard key={w.id} wp={w} active={fx.id === w.id} fav={fav.has(`wp:${w.id}`)} onPick={() => pick(w.id)} onFav={() => fav.toggle(`wp:${w.id}`)} />
					))}
					{sceneShown && (
						<motion.li variants={tileIn} layout className="relative list-none">
							<button onClick={() => pick("scene")} aria-pressed={fx.id === "scene"} className={`w-full overflow-hidden rounded-[var(--radius-md)] text-left transition-shadow ${fx.id === "scene" ? "shadow-[0_0_0_2px_var(--color-corona)]" : "shadow-[0_0_0_1px_var(--color-line)] hover:shadow-[0_0_0_1px_var(--color-mute)]"}`}>
								<div className="grid aspect-video place-items-center bg-[radial-gradient(circle_at_60%_50%,#000_18%,#c9b89a_20%,#2a2118_34%,#050506_60%)]">
									<Orbit size={20} className="text-corona/70" />
								</div>
								<div className="flex items-center justify-between bg-umbra-2 px-3 py-2">
									<span className="truncate text-[length:calc(12.5px*var(--text,1))] font-medium text-corona">Rendered black hole</span>
									<span className="text-[length:calc(11px*var(--text,1))] text-mute">Scene</span>
								</div>
							</button>
							<FavButton on={fav.has("wp:scene")} name="Rendered black hole" onToggle={() => fav.toggle("wp:scene")} />
						</motion.li>
					)}
					{!favOnly && (
						<li className="list-none">
							<button
								onClick={() => input.current?.click()}
								disabled={!!busy}
								className="flex aspect-[16/11] w-full flex-col items-center justify-center gap-1.5 rounded-[var(--radius-md)] border border-dashed border-line text-[length:calc(12.5px*var(--text,1))] text-silver transition-colors hover:border-silver/50 hover:text-corona disabled:opacity-60"
							>
								<ImagePlus size={18} /> {busy === "Adding…" ? busy : "Add an image or video"}
								<span className="text-[length:calc(11px*var(--text,1))] text-mute">MP4, WebM, JPG, PNG, WebP or GIF, up to 400 MB</span>
							</button>
						</li>
					)}
				</motion.ul>
				<input
					ref={input}
					type="file"
					accept="video/mp4,video/webm,image/*"
					hidden
					onChange={(e) => {
						const f = e.target.files?.[0];
						e.target.value = "";
						if (f) void upload(f);
					}}
				/>
				{loaded && !shown.length && !sceneShown && <p className="mt-6 text-center text-[length:calc(12.5px*var(--text,1))] text-mute">{favOnly ? "No favourites yet. Star a wallpaper to keep it here." : `No wallpapers match "${q}".`}</p>}
				{loaded && !list.some((w) => !w.custom) && <p className="mt-4 text-[length:calc(12px*var(--text,1))] leading-relaxed text-mute">This server has no wallpapers of its own. Put MP4, WebM or image files in its wallpapers folder, or add your own here.</p>}
			</div>
			<aside className="flex flex-col gap-3 border-line bg-umbra-2/40 p-5 md:border-l">
				{fx.id === "scene" ? (
					<>
						<h3 className="text-[length:calc(12.5px*var(--text,1))] font-medium text-silver">Rendered black hole</h3>
						<p className="text-[length:calc(12px*var(--text,1))] leading-relaxed text-mute">A scene drawn live on your graphics card. Tune its disk, camera and glow in Singularity Studio.</p>
						<button className={btn} onClick={() => useStore.getState().setUI({ panel: "studio" })}>
							<Orbit size={13} /> Open Singularity Studio
						</button>
					</>
				) : current ? (
					<>
						<WallPreview wp={current} fx={fx} />
						<h3 className="mt-1 text-[length:calc(12.5px*var(--text,1))] font-medium text-silver">Crop and frame</h3>
						<Field name="Zoom">
							<Slider label="Zoom" value={fx.zoom} min={1} max={3} step={0.05} onChange={(v) => patch({ zoom: v })} format={(v) => `${v.toFixed(2)}×`} />
						</Field>
						<Field name="Across">
							<Slider label="Horizontal position" value={fx.posX} min={0} max={100} step={1} onChange={(v) => patch({ posX: v })} format={(v) => `${Math.round(v)}%`} />
						</Field>
						<Field name="Up and down">
							<Slider label="Vertical position" value={fx.posY} min={0} max={100} step={1} onChange={(v) => patch({ posY: v })} format={(v) => `${Math.round(v)}%`} />
						</Field>
						<Field name="Fit">
							<Segmented<WallpaperSettings["fit"]>
								label="Fit"
								value={fx.fit}
								onChange={(v) => patch({ fit: v })}
								options={[
									{ value: "cover", label: "Fill the screen" },
									{ value: "contain", label: "Show all" },
								]}
							/>
						</Field>
						<h3 className="mt-2 text-[length:calc(12.5px*var(--text,1))] font-medium text-silver">Look</h3>
						<Field name="Blur">
							<Slider label="Blur" value={fx.blur} min={0} max={24} step={1} onChange={(v) => patch({ blur: v })} format={(v) => `${Math.round(v)} px`} />
						</Field>
						<Field name="Dim">
							<Slider label="Dim" value={1 - fx.brightness} min={-0.3} max={0.7} step={0.01} onChange={(v) => patch({ brightness: 1 - v })} format={(v) => `${Math.round(v * 100)}%`} />
						</Field>
						{current.kind === "video" && (
							<>
								<h3 className="mt-2 text-[length:calc(12.5px*var(--text,1))] font-medium text-silver">Video</h3>
								<Field name="Speed">
									<Slider label="Playback speed" value={fx.speed} min={0.25} max={2} step={0.05} onChange={(v) => patch({ speed: v })} format={(v) => `${v.toFixed(2)}×`} />
								</Field>
								{duration > 3 ? (
									<>
										<Field name="Start at">
											<Slider label="Trim start" value={fx.trimStart} min={0} max={Math.max(0, duration - 2)} step={0.1} onChange={(v) => patch({ trimStart: Math.min(v, (fx.trimEnd || duration) - 2) })} format={(v) => `${v.toFixed(1)} s`} />
										</Field>
										<Field name="End at">
											<Slider label="Trim end" value={fx.trimEnd || duration} min={2} max={duration} step={0.1} onChange={(v) => patch({ trimEnd: v >= duration - 0.05 ? 0 : Math.max(v, fx.trimStart + 2) })} format={(v) => `${v.toFixed(1)} s`} />
										</Field>
										<p className="text-[length:calc(11.5px*var(--text,1))] text-mute">Loops from {fx.trimStart.toFixed(1)} s to {(fx.trimEnd || duration).toFixed(1)} s of {duration.toFixed(1)} s.</p>
									</>
								) : (
									<p className="text-[length:calc(11.5px*var(--text,1))] text-mute">Trimming is available once the video's length is known.</p>
								)}
								<div className={label}>
									Hold a still frame
									<Switch label="Hold a still frame" checked={fx.still} onChange={(v) => patch({ still: v })} />
								</div>
							</>
						)}
						<button className={`${btn} mt-2`} onClick={autoTheme} disabled={!!busy}>
							<Wand2 size={13} /> {busy === "Reading colours…" ? busy : "Make a theme from this wallpaper"}
						</button>
						{current.custom && (
							<button
								className={`${btn} text-danger`}
								onClick={async () => {
									await remove(current.id);
									pick(list.find((w) => !w.custom)?.id ?? "scene");
									toast(`Removed ${current.name}`);
								}}
							>
								<Trash2 size={13} /> Remove {current.name}
							</button>
						)}
					</>
				) : (
					<p className="text-[length:calc(12px*var(--text,1))] text-mute">{loaded ? "Pick a wallpaper to adjust it." : "Loading wallpapers…"}</p>
				)}
			</aside>
		</div>
	);
}

/* ---------------- Themes ---------------- */

/** A miniature of the home page drawn from a theme's own values, so cards don't depend on the live theme. */
function Swatch({ t, active, fav, onPick, onFav }: { t: ThemeDef; active: boolean; fav: boolean; onPick: () => void; onFav: () => void }) {
	const p = t.values.palette;
	const a = t.values.accentA || "#c9ccd4";
	const b = t.values.accentB || "#ffffff";
	const r = t.values.corner ?? 1;
	return (
		<motion.li variants={tileIn} layout className="relative list-none">
			<motion.button whileHover={{ y: -3 }} whileTap={{ scale: 0.97 }} transition={spring.snappy} onClick={onPick} aria-pressed={active} style={{ borderRadius: 12 * r }} className={`group w-full overflow-hidden text-left transition-shadow ${active ? "shadow-[0_0_0_2px_var(--color-corona)]" : "shadow-[0_0_0_1px_var(--color-line)] hover:shadow-[0_0_0_1px_var(--color-mute)]"}`}>
				<div className="relative h-[86px] overflow-hidden" style={{ background: p?.void || "#050506" }}>
					<div className="absolute inset-x-0 bottom-[-60%] mx-auto aspect-square w-[150%] -translate-x-[16%] rounded-full" style={{ background: p?.umbra, boxShadow: `0 -2px 18px -4px ${b}, inset 0 1px 0 ${b}` }} />
					<div className="absolute left-3 top-3 flex items-center gap-1.5">
						<span className="size-3 rounded-full" style={{ boxShadow: `inset 0 0 0 1.5px ${a}` }} />
						<span className="h-1.5 w-10 rounded-full" style={{ background: p?.silver, opacity: 0.8 }} />
					</div>
					<div className="absolute left-1/2 top-[38px] h-3 w-[60%] -translate-x-1/2" style={{ borderRadius: 4 * r, background: p?.umbra2, boxShadow: `inset 0 0 0 1px ${p?.line}` }} />
					{active && (
						<motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={spring.bouncy} className="absolute bottom-2 right-2 grid size-5 place-items-center rounded-full bg-corona text-void">
							<Check size={11} strokeWidth={3} />
						</motion.span>
					)}
				</div>
				<div className="flex items-center justify-between bg-umbra-2 px-3 py-2">
					<span className="truncate text-[length:calc(12.5px*var(--text,1))] font-medium text-corona">{t.name}</span>
					{!t.builtIn && <span className="text-[length:calc(11px*var(--text,1))] text-mute">Yours</span>}
				</div>
			</motion.button>
			<FavButton on={fav} name={t.name} onToggle={onFav} />
		</motion.li>
	);
}

/** The live preview: real interface pieces drawn with the current settings, so colours, corners, glass and font all show. */
function ThemePreview() {
	const [on, setOn] = useState(true);
	return (
		<div className="relative overflow-hidden rounded-[var(--radius-lg)] bg-void p-4 hairline">
			<div className="pointer-events-none absolute -right-10 -top-14 size-48 rounded-full opacity-60 blur-2xl" style={{ background: "radial-gradient(circle, var(--accent-a), transparent 65%)" }} />
			<div className="lg relative flex items-center gap-2 rounded-[var(--radius-md)] border border-line p-2">
				<Logo size={22} />
				<span className="rounded-[var(--radius-sm)] bg-penumbra px-2.5 py-1 text-[length:calc(12px*var(--text,1))] text-corona">New tab</span>
				<span className="ml-auto flex h-7 flex-1 items-center rounded-[var(--radius-sm)] bg-umbra-2 px-2 text-[length:calc(11.5px*var(--text,1))] text-mute hairline">Search or enter a URL</span>
			</div>
			<div className="lg relative mt-3 rounded-[var(--radius-md)] border border-line p-3">
				<p className="text-[length:calc(14px*var(--text,1))] font-medium text-corona">Every change shows right away</p>
				<p className="mt-1 text-[length:calc(12px*var(--text,1))] leading-relaxed text-silver">This preview and the whole app use the theme as you edit it.</p>
				<div className="mt-3 flex items-center gap-2">
					<button className="rounded-[var(--radius-sm)] bg-corona px-3 py-1.5 text-[length:calc(12px*var(--text,1))] font-medium text-void">Primary</button>
					<button className={btn}>Secondary</button>
					<span className="ml-auto">
						<Switch label="Preview switch" checked={on} onChange={setOn} />
					</span>
				</div>
			</div>
		</div>
	);
}

function ThemesTab() {
	const st = useStore((s) => s.settings);
	const custom = useStore((s) => s.customThemes);
	const set = useStore((s) => s.setSettings);
	const saveTheme = useStore((s) => s.saveTheme);
	const removeTheme = useStore((s) => s.removeTheme);
	const fav = useFavorites();
	const { list, loaded, load } = useWallpapers();
	const [name, setName] = useState("");
	const [q, setQ] = useState("");
	const [favOnly, setFavOnly] = useState(false);
	const [code, setCode] = useState("");
	const [busy, setBusy] = useState(false);
	useEffect(() => {
		if (!loaded) void load();
	}, [loaded, load]);
	const all = useMemo(() => [...PRESET_THEMES, ...custom], [custom]);
	const shown = all.filter((t) => t.name.toLowerCase().includes(q.trim().toLowerCase()) && (!favOnly || fav.has(`theme:${t.id}`)));
	const current = all.find((t) => t.id === st.themeId);
	// Editing a built-in theme turns it into an unsaved custom one.
	const edit = (patch: Partial<Settings>) => set({ ...patch, themeId: current?.builtIn ? "unsaved" : st.themeId });
	const apply = (t: ThemeDef) => set({ ...t.values, themeId: t.id });
	const wallpaper = list.find((w) => w.id === st.wallpaper.id);

	const save = (asNew: boolean) => {
		const base = !asNew && current && !current.builtIn ? current : null;
		const t: ThemeDef = { id: base?.id || `custom-${Math.random().toString(36).slice(2, 9)}`, name: (name.trim() || base?.name || `${current?.name || "Custom"} copy`).slice(0, 40), values: themeFromSettings(useStore.getState().settings) };
		saveTheme(t);
		set({ themeId: t.id });
		setName("");
		toast(base ? `Saved ${t.name}` : `Saved as ${t.name}`, { kind: "success" });
	};
	const adopt = (t: ThemeDef, how: string) => {
		saveTheme(t);
		apply(t);
		toast(`${how} ${t.name}`, { kind: "success" });
	};
	const importFile = () => {
		const input = document.createElement("input");
		input.type = "file";
		input.accept = "application/json,.json";
		input.onchange = async () => {
			const f = input.files?.[0];
			if (!f) return;
			try {
				adopt(parseThemeFile(await f.text()), "Imported");
			} catch (e) {
				toast(`Couldn't import the theme. ${(e as Error).message}`, { kind: "error" });
			}
		};
		input.click();
	};
	const exported = (): ThemeDef => ({ id: "export", name: (name.trim() || current?.name || "Custom theme").slice(0, 40), values: themeFromSettings(useStore.getState().settings) });
	const exportFile = () => {
		const t = exported();
		downloadFile(`shirasaya-theme-${t.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.json`, themeFile(t), "application/json");
	};
	const copyCode = async () => {
		try {
			const c = await themeCode(exported());
			await navigator.clipboard.writeText(c);
			toast(`Copied the code for ${exported().name}. Anyone can paste it into their Workshop.`, { kind: "success" });
		} catch {
			toast("Couldn't copy the code. Allow clipboard access for this site and try again.", { kind: "error" });
		}
	};
	const useCode = async () => {
		try {
			adopt(await parseThemeCode(code), "Added");
			setCode("");
		} catch (e) {
			toast(`Couldn't use that code. ${(e as Error).message}`, { kind: "error" });
		}
	};
	const autoTheme = async () => {
		if (!wallpaper) return;
		setBusy(true);
		try {
			set({ ...(await themeFromWallpaper(wallpaper)), themeId: "unsaved" });
			toast(`Made a theme from ${wallpaper.name}. Save it to keep it.`, { kind: "success" });
		} catch (e) {
			toast(`Couldn't read ${wallpaper.name}'s colours. ${(e as Error).message}`, { kind: "error" });
		} finally {
			setBusy(false);
		}
	};

	return (
		<div className="grid min-h-full md:grid-cols-[1fr_340px]">
			<div className="p-5">
				<Finder q={q} setQ={setQ} favOnly={favOnly} setFavOnly={setFavOnly} placeholder="Search themes" />
				<motion.ul variants={stagger(0.02)} initial="hidden" animate="show" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
					{shown.map((t) => (
						<Swatch key={t.id} t={t} active={st.themeId === t.id} fav={fav.has(`theme:${t.id}`)} onPick={() => apply(t)} onFav={() => fav.toggle(`theme:${t.id}`)} />
					))}
				</motion.ul>
				{!shown.length && <p className="mt-6 text-center text-[length:calc(12.5px*var(--text,1))] text-mute">{favOnly ? "No favourites yet. Star a theme to keep it here." : `No themes match "${q}".`}</p>}
				<AnimatePresence>
					{st.themeId === "unsaved" && (
						<motion.p initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-4 text-[length:calc(12.5px*var(--text,1))] text-mute">
							This theme isn't saved yet. Name it and save it to keep it.
						</motion.p>
					)}
				</AnimatePresence>
				<div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-5">
					<input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder={current && !current.builtIn ? current.name : "Name your theme"} aria-label="Theme name" className="h-8 w-56 rounded-[var(--radius-sm)] bg-umbra-2 px-2.5 text-[length:calc(12.5px*var(--text,1))] outline-none hairline focus:bg-penumbra" />
					{current && !current.builtIn ? (
						<button className={btn} onClick={() => save(false)}>
							<Save size={13} /> Save
						</button>
					) : null}
					<button className={btn} onClick={() => save(true)}>
						<Copy size={13} /> {current && !current.builtIn ? "Duplicate" : "Save as new"}
					</button>
					{current && !current.builtIn && (
						<button
							className={`${btn} text-danger`}
							onClick={() => {
								const gone = current;
								removeTheme(gone.id);
								apply(PRESET_THEMES[0]);
								toast(`Deleted ${gone.name}`, { action: { label: "Undo", run: () => adopt(gone, "Restored") } });
							}}
						>
							<Trash2 size={13} /> Delete
						</button>
					)}
					<button className={btn} onClick={autoTheme} disabled={busy || !wallpaper} title={wallpaper ? `Read the colours of ${wallpaper.name}` : "Pick an image or video wallpaper first"}>
						<Wand2 size={13} /> {busy ? "Reading colours…" : "From my wallpaper"}
					</button>
				</div>
				<h3 className="mb-2 mt-6 text-[length:calc(12.5px*var(--text,1))] font-medium text-silver">Share</h3>
				<div className="flex flex-wrap items-center gap-2">
					<button className={btn} onClick={copyCode}>
						<Share2 size={13} /> Copy share code
					</button>
					<button className={btn} onClick={exportFile}>
						<Download size={13} /> Save as file
					</button>
					<button className={btn} onClick={importFile}>
						<Upload size={13} /> Open a file
					</button>
				</div>
				<div className="mt-2 flex gap-2">
					<input value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === "Enter" && code.trim() && void useCode()} placeholder="Paste a theme code (starts with SHR1.)" aria-label="Theme code" className="h-8 min-w-0 flex-1 rounded-[var(--radius-sm)] bg-umbra-2 px-2.5 font-mono text-[length:calc(12px*var(--text,1))] outline-none hairline focus:bg-penumbra" />
					<button className={btn} onClick={useCode} disabled={!code.trim()}>
						<ClipboardPaste size={13} /> Use code
					</button>
				</div>
			</div>
			<aside className="flex flex-col gap-3 border-line bg-umbra-2/40 p-5 md:border-l">
				<ThemePreview />
				<h3 className="mt-2 text-[length:calc(12.5px*var(--text,1))] font-medium text-silver">Colours</h3>
				<div className="grid grid-cols-2 gap-x-3 gap-y-2">
					{PAL_LABELS.map(([k, l]) => (
						<label key={k} className="flex items-center gap-2 text-[length:calc(12px*var(--text,1))] text-silver">
							<input type="color" value={st.palette[k]} onChange={(e) => edit({ palette: { ...st.palette, [k]: e.target.value } })} aria-label={l} className="h-6 w-7 shrink-0 cursor-pointer rounded border-0 bg-transparent" />
							<span className="truncate">{l}</span>
						</label>
					))}
					<label className="flex items-center gap-2 text-[length:calc(12px*var(--text,1))] text-silver">
						<input type="color" value={st.accentA} onChange={(e) => edit({ accentA: e.target.value })} aria-label="Accent" className="h-6 w-7 cursor-pointer rounded border-0 bg-transparent" />
						Accent
					</label>
					<label className="flex items-center gap-2 text-[length:calc(12px*var(--text,1))] text-silver">
						<input type="color" value={st.accentB} onChange={(e) => edit({ accentB: e.target.value })} aria-label="Highlight" className="h-6 w-7 cursor-pointer rounded border-0 bg-transparent" />
						Highlight
					</label>
				</div>
				<div className={label}>
					Light theme
					<Switch label="Light theme" checked={st.light} onChange={(v) => edit({ light: v })} />
				</div>
				<h3 className="mt-2 text-[length:calc(12.5px*var(--text,1))] font-medium text-silver">Type and shape</h3>
				<Segmented label="Font" value={st.font} onChange={(v) => edit({ font: v })} options={[{ value: "geist", label: "Geist" }, { value: "system", label: "System" }, { value: "mono", label: "Mono" }, { value: "serif", label: "Serif" }]} />
				<Field name="Corners">
					<Slider label="Corner roundness" value={st.corner} min={0} max={2} step={0.05} onChange={(v) => edit({ corner: v })} format={(v) => (v < 0.1 ? "Square" : `${Math.round(v * 100)}%`)} />
				</Field>
				<Segmented label="Tabs" value={st.tabStyle} onChange={(v) => edit({ tabStyle: v })} options={[{ value: "pill", label: "Pill" }, { value: "line", label: "Underline" }, { value: "minimal", label: "Minimal" }]} />
				<h3 className="mt-2 text-[length:calc(12.5px*var(--text,1))] font-medium text-silver">Glass</h3>
				<Segmented label="Surfaces" value={st.surface} onChange={(v) => edit({ surface: v })} options={[{ value: "liquid", label: "Liquid glass" }, { value: "solid", label: "Solid" }]} />
				{st.surface === "liquid" && (
					<>
						<Field name="Blur">
							<Slider label="Glass blur" value={st.glass.blur} min={0} max={40} step={1} onChange={(v) => edit({ glass: { ...st.glass, blur: v } })} format={(v) => `${Math.round(v)} px`} />
						</Field>
						<Field name="Tint">
							<Slider label="Glass tint" value={st.glass.tint} min={0.1} max={0.9} step={0.01} onChange={(v) => edit({ glass: { ...st.glass, tint: v } })} format={(v) => `${Math.round(v * 100)}%`} />
						</Field>
					</>
				)}
				<h3 className="mt-2 text-[length:calc(12.5px*var(--text,1))] font-medium text-silver">Cursor</h3>
				<Field name="Effect">
					<Select label="Cursor effect" value={st.trail.mode} onChange={(v) => edit({ trail: { ...st.trail, mode: v } })} options={TRAILS} />
				</Field>
				{st.trail.mode !== "off" && (
					<label className={label}>
						Colour
						<input type="color" value={st.trail.color} onChange={(e) => edit({ trail: { ...st.trail, color: e.target.value } })} aria-label="Cursor effect colour" className="h-6 w-7 cursor-pointer rounded border-0 bg-transparent" />
					</label>
				)}
				<p className="-mt-1 text-[length:calc(11.5px*var(--text,1))] text-mute">Shows with a mouse or trackpad; touch screens have no cursor.</p>
				<h3 className="mt-2 text-[length:calc(12.5px*var(--text,1))] font-medium text-silver">Sounds</h3>
				<div className="flex items-center gap-2">
					<Segmented label="Interface sounds" value={st.sounds} onChange={(v) => edit({ sounds: v })} options={SOUNDS} />
					<button className={`${btn} ml-auto`} onClick={() => playTap(st.sounds === "off" ? "soft" : st.sounds, st.soundVolume)} aria-label="Play a sample">
						<Volume2 size={13} />
					</button>
				</div>
				{st.sounds !== "off" && (
					<Field name="Volume">
						<Slider label="Sound volume" value={st.soundVolume} min={0.05} max={1} step={0.05} onChange={(v) => set({ soundVolume: v })} format={(v) => `${Math.round(v * 100)}%`} />
					</Field>
				)}
				<h3 className="mt-2 text-[length:calc(12.5px*var(--text,1))] font-medium text-silver">Motion</h3>
				<Field name="Intensity">
					<Slider label="Animation intensity" value={st.motionIntensity} max={1.5} onChange={(v) => edit({ motionIntensity: v })} format={(v) => `${Math.round(v * 100)}%`} />
				</Field>
				<Field name="Speed">
					<Slider label="Transition speed" min={0.5} max={2} step={0.1} value={st.transitionSpeed} onChange={(v) => edit({ transitionSpeed: v })} format={(v) => `${v.toFixed(1)}x`} />
				</Field>
			</aside>
		</div>
	);
}

export default function Workshop({ open, onClose, tab: initial }: { open: boolean; onClose: () => void; tab: WorkshopTab }) {
	const [tab, setTab] = useState<WorkshopTab>(initial);
	useEffect(() => {
		if (open) setTab(initial);
	}, [open, initial]);
	return (
		<Sheet
			open={open}
			onClose={onClose}
			title="Workshop"
			icon={Palette}
			width={1040}
			actions={
				<div className="mr-1">
					<Segmented<WorkshopTab>
						label="Workshop section"
						value={tab}
						onChange={setTab}
						options={[
							{ value: "wallpapers", label: "Wallpapers" },
							{ value: "themes", label: "Themes" },
						]}
					/>
				</div>
			}
		>
			{tab === "wallpapers" ? <WallpapersTab onThemeMade={() => setTab("themes")} /> : <ThemesTab />}
		</Sheet>
	);
}

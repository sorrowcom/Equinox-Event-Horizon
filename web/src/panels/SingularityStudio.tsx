// Singularity Studio: tune the home black hole live. The panel docks to the right so the scene
// behind it is the preview; every change shows on the next frame.
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Download, ImagePlus, RotateCcw, Trash2, Upload, X } from "lucide-react";
import { useStore, type GlobeQuality, type WallpaperSettings } from "../state/store";
import { useWallpapers, type Wallpaper } from "../lib/wallpapers";
import { ENVIRONMENTS, HOLE_ENVS, isHoleEnv, type BlackHoleSettings, type HoleEnvironment } from "../scenes/environments";
import { Segmented } from "../components/ui/primitives";
import { toast } from "../components/ui/toast";
import { downloadFile } from "../lib/io";
import { spring } from "../lib/motion";
import { HOME } from "../lib/url";

/** Colour looks for the disk, applied on top of whichever environment is chosen. */
const LOOKS: { name: string; diskA: string; diskB: string; starTint: string }[] = [
	{ name: "Gargantua", diskA: "#ffe9c7", diskB: "#ff7a24", starTint: "#9aa7c7" },
	{ name: "Platinum", diskA: "#ffffff", diskB: "#8d929e", starTint: "#b9bdc7" },
	{ name: "Ember", diskA: "#ffd2a1", diskB: "#b3261e", starTint: "#8f7a8a" },
	{ name: "Ice", diskA: "#f3fbff", diskB: "#4f86c6", starTint: "#8fb3ff" },
	{ name: "Quasar", diskA: "#fff8f0", diskB: "#c084fc", starTint: "#a99ae8" },
];

type NumKey = { [K in keyof BlackHoleSettings]: BlackHoleSettings[K] extends number ? K : never }[keyof BlackHoleSettings];
const SLIDERS: { group: string; rows: { k: NumKey; label: string; min: number; max: number; fmt?: (v: number) => string }[] }[] = [
	{
		group: "Disk",
		rows: [
			{ k: "disk", label: "Light", min: 0, max: 1.5 },
			{ k: "rotation", label: "Rotation speed", min: 0, max: 3, fmt: (v) => `${v.toFixed(1)}x` },
			{ k: "turbulence", label: "Turbulence", min: 0, max: 1.5 },
			{ k: "diskSize", label: "Size", min: 0.5, max: 1.5 },
			{ k: "doppler", label: "Doppler beaming", min: 0, max: 1.2 },
		],
	},
	{
		group: "Camera",
		rows: [
			{ k: "tilt", label: "Angle above the disk", min: 0, max: 40, fmt: (v) => `${v.toFixed(0)}°` },
			{ k: "distance", label: "Distance", min: 0.6, max: 1.6, fmt: (v) => `${v.toFixed(2)}x` },
		],
	},
	{
		group: "Light and space",
		rows: [
			{ k: "lensing", label: "Gravitational distortion", min: 0, max: 1.5 },
			{ k: "bloom", label: "Bloom", min: 0, max: 2 },
			{ k: "exposure", label: "Exposure", min: 0.4, max: 2 },
			{ k: "stars", label: "Stars", min: 0, max: 1.5 },
			{ k: "particles", label: "Infalling dust", min: 0, max: 1 },
			{ k: "speed", label: "Animation speed", min: 0, max: 2, fmt: (v) => `${v.toFixed(1)}x` },
		],
	},
];

const RANGES = Object.fromEntries(SLIDERS.flatMap((g) => g.rows.map((r) => [r.k, [r.min, r.max]]))) as Record<NumKey, [number, number]>;
const HEX = /^#[0-9a-f]{6}$/i;

/** Validates an imported studio file: known keys only, numbers clamped to their ranges, colours as #rrggbb. */
export function parseStudioFile(text: string): BlackHoleSettings | null {
	if (text.length > 16_384) return null;
	let raw: unknown;
	try {
		raw = JSON.parse(text);
	} catch {
		return null;
	}
	const src = (raw && typeof raw === "object" && "blackhole" in raw ? (raw as { blackhole: unknown }).blackhole : raw) as Record<string, unknown> | null;
	if (!src || typeof src !== "object") return null;
	const out: BlackHoleSettings = { ...ENVIRONMENTS.eventhorizon.s };
	for (const k of Object.keys(out) as (keyof BlackHoleSettings)[]) {
		const v = src[k];
		if (k === "diskA" || k === "diskB" || k === "starTint") {
			if (typeof v === "string" && HEX.test(v)) out[k] = v.toLowerCase();
		} else if (typeof v === "number" && Number.isFinite(v)) {
			const [lo, hi] = RANGES[k as NumKey];
			out[k as NumKey] = Math.min(hi, Math.max(lo, v));
		}
	}
	return out;
}

function Row({ label, value, min, max, fmt, onChange }: { label: string; value: number; min: number; max: number; fmt?: (v: number) => string; onChange: (v: number) => void }) {
	const pct = ((value - min) / (max - min)) * 100;
	return (
		<label className="group grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1.5 py-1.5">
			<span className="text-[12.5px] text-silver">{label}</span>
			<span className="text-[11.5px] tabular-nums text-mute">{fmt ? fmt(value) : value.toFixed(2)}</span>
			<span className="relative col-span-2 h-4">
				<span className="absolute top-1/2 h-[2px] w-full -translate-y-1/2 bg-penumbra" />
				<span className="absolute top-1/2 h-[2px] -translate-y-1/2 bg-[linear-gradient(90deg,var(--hole-b),var(--hole-a))]" style={{ width: `${pct}%` }} />
				<span className="pointer-events-none absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-corona shadow-[0_0_0_3px_rgba(0,0,0,0.6)] transition-transform group-active:scale-125" style={{ left: `${pct}%` }} />
				<input type="range" min={min} max={max} step={(max - min) / 200} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label={label} className="absolute inset-0 w-full cursor-pointer opacity-0" />
			</span>
		</label>
	);
}

/** A tiny CSS rendition of each environment: a shadow, a tilted disk and its lensed arc. */
function EnvSwatch({ env, active }: { env: HoleEnvironment; active: boolean }) {
	const s = ENVIRONMENTS[env].s;
	const tilt = Math.max(0.12, Math.sin((s.tilt * Math.PI) / 180) * 2.2);
	return (
		<span className="relative block h-[58px] overflow-hidden bg-void">
			<span className="absolute left-1/2 top-1/2 h-[46px] w-[46px] -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ boxShadow: `0 0 0 2px ${s.diskA}55, 0 0 18px 2px ${s.diskB}${s.disk > 0.5 ? "66" : "22"}` }} />
			<span
				className={`absolute left-1/2 top-1/2 h-[18px] w-[118px] -translate-x-1/2 -translate-y-1/2 rounded-[50%] ${active ? "animate-[spin_9s_linear_infinite]" : ""}`}
				style={{
					transform: `translate(-50%,-50%) scaleY(${tilt})`,
					background: `conic-gradient(from 0deg, ${s.diskB}00, ${s.diskA}${s.disk > 0.5 ? "ee" : "55"}, ${s.diskB}aa, ${s.diskB}00 60%, ${s.diskA}88, ${s.diskB}00)`,
					opacity: Math.min(1, s.disk + 0.2),
					maskImage: "radial-gradient(closest-side, transparent 38%, #000 42%)",
				}}
			/>
			<span className="absolute left-1/2 top-1/2 size-[24px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-void" />
		</span>
	);
}

/** A wallpaper's thumbnail: a still from a few seconds in for videos, the picture itself for images. */
function WallThumb({ wp }: { wp: Wallpaper }) {
	return wp.kind === "video" ? <video src={`${wp.url}#t=3`} muted playsInline preload="metadata" className="h-[58px] w-full object-cover" /> : <img src={wp.url} alt="" loading="lazy" className="h-[58px] w-full object-cover" />;
}

function WallpaperSection() {
	const fx = useStore((s) => s.settings.wallpaper);
	const set = useStore((s) => s.setSettings);
	const { list, loaded, load, add, remove } = useWallpapers();
	const [busy, setBusy] = useState(false);
	const input = useRef<HTMLInputElement>(null);
	useEffect(() => {
		if (!loaded) void load();
	}, [loaded, load]);
	const patch = (p: Partial<WallpaperSettings>) => set({ wallpaper: { ...fx, ...p } });
	const current = list.find((w) => w.id === fx.id);
	return (
		<section>
			<h3 className="mb-2 mt-4 text-[12px] font-medium text-mute">Wallpaper</h3>
			<div className="grid grid-cols-2 gap-2">
				{list.map((w) => (
					<button
						key={w.id}
						onClick={() => patch({ id: w.id })}
						aria-pressed={fx.id === w.id}
						className={`group relative overflow-hidden rounded-[10px] text-left transition-shadow ${fx.id === w.id ? "ring-1 ring-corona" : "ring-1 ring-line hover:ring-silver/50"}`}
					>
						<WallThumb wp={w} />
						<span className="block truncate px-2.5 py-1.5 text-[12px] text-corona">{w.name}</span>
					</button>
				))}
				<button onClick={() => patch({ id: "scene" })} aria-pressed={fx.id === "scene"} className={`overflow-hidden rounded-[10px] text-left transition-shadow ${fx.id === "scene" ? "ring-1 ring-corona" : "ring-1 ring-line hover:ring-silver/50"}`}>
					<EnvSwatch env="eventhorizon" active={false} />
					<span className="block px-2.5 py-1.5 text-[12px] text-corona">Rendered black hole</span>
				</button>
				<button
					onClick={() => input.current?.click()}
					disabled={busy}
					className="flex min-h-[86px] flex-col items-center justify-center gap-1.5 rounded-[10px] text-[12px] border border-dashed border-line text-silver transition-colors hover:border-silver/50 hover:text-corona disabled:opacity-60"
				>
					<ImagePlus size={16} /> {busy ? "Adding…" : "Add your own"}
				</button>
				<input
					ref={input}
					type="file"
					accept="video/mp4,video/webm,image/*"
					hidden
					onChange={async (e) => {
						const f = e.target.files?.[0];
						e.target.value = "";
						if (!f) return;
						setBusy(true);
						try {
							patch({ id: await add(f) });
							toast(`${f.name} is your wallpaper. It's saved in this browser only.`, { kind: "success" });
						} catch (err) {
							toast(err instanceof Error ? err.message : "Couldn't save that file in this browser. Free up storage and try again.", { kind: "error" });
						} finally {
							setBusy(false);
						}
					}}
				/>
			</div>
			{loaded && !list.some((w) => !w.custom) && <p className="mt-2 text-[11.5px] leading-relaxed text-mute">This server has no wallpapers yet. Put MP4, WebM or image files in its wallpapers folder, or add your own here.</p>}
			{current && (
				<>
					<Row label="Blur" value={fx.blur} min={0} max={24} fmt={(v) => `${Math.round(v)} px`} onChange={(v) => patch({ blur: v })} />
					<Row label="Brightness" value={fx.brightness} min={0.3} max={1.3} fmt={(v) => `${Math.round(v * 100)}%`} onChange={(v) => patch({ brightness: v })} />
					<Row label="Position" value={fx.posX} min={0} max={100} fmt={(v) => (v < 40 ? "Left" : v > 60 ? "Right" : "Centre")} onChange={(v) => patch({ posX: v })} />
					{current.kind === "video" && <Row label="Playback speed" value={fx.speed} min={0.25} max={2} fmt={(v) => `${v.toFixed(2)}×`} onChange={(v) => patch({ speed: v })} />}
					<div className="mt-2 flex items-center gap-2">
						<Segmented<WallpaperSettings["fit"]>
							label="Fit"
							value={fx.fit}
							onChange={(v) => patch({ fit: v })}
							options={[
								{ value: "cover", label: "Fill" },
								{ value: "contain", label: "Fit" },
							]}
						/>
						{current.kind === "video" && (
							<label className="ml-auto flex items-center gap-2 text-[12px] text-silver">
								<input type="checkbox" checked={fx.still} onChange={(e) => patch({ still: e.target.checked })} className="accent-[var(--color-corona)]" />
								Still frame
							</label>
						)}
					</div>
					{current.custom && (
						<button
							onClick={async () => {
								await remove(current.id);
								patch({ id: list.find((w) => !w.custom)?.id ?? "scene" });
								toast(`Removed ${current.name}`);
							}}
							className="mt-3 flex h-8 items-center gap-1.5 rounded-[8px] px-2.5 text-[12px] text-danger hover:bg-umbra-2"
						>
							<Trash2 size={13} /> Remove {current.name}
						</button>
					)}
				</>
			)}
		</section>
	);
}

export default function SingularityStudio({ open, onClose }: { open: boolean; onClose: () => void }) {
	const st = useStore((s) => s.settings);
	const set = useStore((s) => s.setSettings);
	const onHome = useStore((s) => s.tabs.find((t) => t.id === s.activeId)?.url === HOME);
	const file = useRef<HTMLInputElement>(null);
	const bh = st.blackhole;
	const env: HoleEnvironment | null = isHoleEnv(st.scene) ? st.scene : null;
	const sceneOn = st.wallpaper.id === "scene";
	const edit = (patch: Partial<BlackHoleSettings>) => set({ blackhole: { ...bh, ...patch }, ...(env ? {} : { scene: "eventhorizon" as const }), wallpaper: { ...st.wallpaper, id: "scene" } });
	const pick = (e: HoleEnvironment) => set({ scene: e, blackhole: { ...ENVIRONMENTS[e].s }, wallpaper: { ...st.wallpaper, id: "scene" } });

	return (
		<AnimatePresence>
			{open && (
				<motion.aside
					key="studio"
					role="dialog"
					aria-label="Wallpaper Studio"
					initial={{ x: 40, opacity: 0 }}
					animate={{ x: 0, opacity: 1 }}
					exit={{ x: 40, opacity: 0 }}
					transition={spring.soft}
					className="lg fixed bottom-3 right-3 top-[62px] z-[60] flex w-[min(360px,calc(100vw-24px))] flex-col overflow-hidden rounded-[14px] border border-line bg-umbra/80 shadow-2xl backdrop-blur-xl"
					style={{ ["--hole-a" as string]: sceneOn ? bh.diskA : "#f4f4f6", ["--hole-b" as string]: sceneOn ? bh.diskB : "#5c5c66" }}
					onKeyDown={(e) => e.key === "Escape" && onClose()}
				>
					<header className="flex items-center gap-2 border-b border-line px-4 py-3">
						<h2 className="mr-auto text-[14px] font-medium text-corona">Wallpaper Studio</h2>
						<button onClick={() => file.current?.click()} aria-label="Import black hole settings" title="Import" className="grid size-8 place-items-center rounded-[8px] text-silver hover:bg-umbra-2">
							<Upload size={15} />
						</button>
						<button
							onClick={() => downloadFile("equinox-black-hole.json", JSON.stringify({ equinox: "singularity-studio", version: 1, blackhole: bh }, null, 2), "application/json")}
							aria-label="Export black hole settings"
							title="Export"
							className="grid size-8 place-items-center rounded-[8px] text-silver hover:bg-umbra-2"
						>
							<Download size={15} />
						</button>
						<button onClick={onClose} aria-label="Close Wallpaper Studio" className="grid size-8 place-items-center rounded-[8px] text-silver hover:bg-umbra-2">
							<X size={16} />
						</button>
						<input
							ref={file}
							type="file"
							accept="application/json,.json"
							hidden
							onChange={async (e) => {
								const f = e.target.files?.[0];
								e.target.value = "";
								if (!f) return;
								const parsed = f.size <= 16_384 ? parseStudioFile(await f.text()) : null;
								if (!parsed) return void toast("That file isn't a Singularity Studio export. Export one from this panel and try again.", { kind: "error" });
								set({ blackhole: parsed, ...(env ? {} : { scene: "eventhorizon" as const }) });
								toast("Black hole settings imported", { kind: "success" });
							}}
						/>
					</header>
					<div className="flex-1 overflow-y-auto px-4 pb-4">
						{!onHome && <p className="mt-3 rounded-[10px] bg-umbra-2 px-3 py-2 text-[12px] text-silver">Changes show on the home page. Open a new tab to watch them live.</p>}
						<WallpaperSection />
						{sceneOn && (
							<>
								<h3 className="mb-2 mt-6 text-[12px] font-medium text-mute">Black hole</h3>
								<div className="grid grid-cols-2 gap-2">
									{HOLE_ENVS.map((e) => (
										<button key={e} onClick={() => pick(e)} aria-pressed={env === e} className={`overflow-hidden rounded-[10px] text-left transition-shadow ${env === e ? "ring-1 ring-corona" : "ring-1 ring-line hover:ring-silver/50"}`}>
											<EnvSwatch env={e} active={env === e} />
											<span className="block px-2.5 py-1.5 text-[12px] text-corona">{ENVIRONMENTS[e].name}</span>
										</button>
									))}
								</div>
								{env && <p className="mt-2 text-[11.5px] leading-relaxed text-mute">{ENVIRONMENTS[env].blurb}</p>}

								<h3 className="mb-2 mt-5 text-[12px] font-medium text-mute">Colour</h3>
								<div className="flex flex-wrap gap-1.5">
									{LOOKS.map((l) => (
										<button
											key={l.name}
											onClick={() => edit({ diskA: l.diskA, diskB: l.diskB, starTint: l.starTint })}
											className="flex h-7 items-center gap-1.5 rounded-full pl-1 pr-2.5 text-[11.5px] text-silver ring-1 ring-line hover:text-corona hover:ring-silver/50"
										>
											<span className="size-5 rounded-full" style={{ background: `radial-gradient(circle at 50% 50%, #000 34%, ${l.diskA} 40%, ${l.diskB} 70%, transparent 72%)` }} />
											{l.name}
										</button>
									))}
								</div>
								<div className="mt-3 flex gap-4 text-[12px] text-silver">
									{(
										[
											["diskA", "Inner disk"],
											["diskB", "Outer disk"],
											["starTint", "Starlight"],
										] as const
									).map(([k, label]) => (
										<label key={k} className="flex items-center gap-2">
											<input type="color" value={bh[k]} onChange={(e) => edit({ [k]: e.target.value })} aria-label={`${label} colour`} className="h-6 w-7 cursor-pointer rounded border-0 bg-transparent" />
											{label}
										</label>
									))}
								</div>

								{SLIDERS.map((g) => (
									<section key={g.group}>
										<h3 className="mb-1 mt-5 text-[12px] font-medium text-mute">{g.group}</h3>
										{g.rows.map((r) => (
											<Row key={r.k} label={r.label} value={bh[r.k]} min={r.min} max={r.max} fmt={r.fmt} onChange={(v) => edit({ [r.k]: v })} />
										))}
									</section>
								))}

								<h3 className="mb-2 mt-5 text-[12px] font-medium text-mute">Shader quality</h3>
								<Segmented<GlobeQuality>
									label="Shader quality"
									value={st.graphics.globeQuality}
									onChange={(v) => set({ graphics: { ...st.graphics, globeQuality: v, preset: "custom" } })}
									options={[
										{ value: "low", label: "Low" },
										{ value: "medium", label: "Medium" },
										{ value: "high", label: "High" },
										{ value: "ultra", label: "Ultra" },
									]}
								/>
								<p className="mt-2 text-[11.5px] text-mute">Higher quality traces each light ray in more steps. The render scale still drops on its own if frames slow down.</p>
							</>
						)}
					</div>
					{sceneOn && (
						<footer className="border-t border-line px-4 py-2.5">
							<button onClick={() => pick(env || "eventhorizon")} className="flex h-8 items-center gap-1.5 rounded-[8px] px-2.5 text-[12px] text-silver hover:bg-umbra-2">
								<RotateCcw size={13} /> Reset to {ENVIRONMENTS[env || "eventhorizon"].name}
							</button>
						</footer>
					)}
				</motion.aside>
			)}
		</AnimatePresence>
	);
}

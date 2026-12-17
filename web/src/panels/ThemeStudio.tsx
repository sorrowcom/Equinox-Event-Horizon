// Theme Studio: pick a preset, edit colours live, save, duplicate, import and export.
// Every change applies immediately (the whole app is the preview); theme files are data only.
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { Palette, Copy, Download, Upload, Trash2, Save, Check } from "lucide-react";
import { useStore, type Settings } from "../state/store";
import { PRESET_THEMES, parseThemeFile, themeFile, themeFromSettings, type Palette as Pal, type ThemeDef } from "../lib/themes";
import { Segmented, Select, Sheet, Slider, Switch } from "../components/ui/primitives";
import { Logo } from "../components/ui/Logo";
import { downloadFile } from "../lib/io";
import { toast } from "../components/ui/toast";
import { spring, stagger, tileIn } from "../lib/motion";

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

/** A miniature of the home page drawn from a theme's own values, so cards don't depend on the live theme. */
function Swatch({ t, active, onPick }: { t: ThemeDef; active: boolean; onPick: () => void }) {
	const p = t.values.palette;
	const a = t.values.accentA || "#c9ccd4";
	const b = t.values.accentB || "#ffffff";
	return (
		<motion.li variants={tileIn} layout className="list-none">
			<motion.button whileHover={{ y: -3 }} whileTap={{ scale: 0.97 }} transition={spring.snappy} onClick={onPick} aria-pressed={active} className={`group w-full overflow-hidden rounded-[12px] text-left transition-shadow ${active ? "shadow-[0_0_0_2px_var(--color-corona)]" : "shadow-[0_0_0_1px_var(--color-line)] hover:shadow-[0_0_0_1px_var(--color-mute)]"}`}>
				<div className="relative h-[86px] overflow-hidden" style={{ background: p?.void || "#050506" }}>
					<div className="absolute inset-x-0 bottom-[-60%] mx-auto aspect-square w-[150%] -translate-x-[16%] rounded-full" style={{ background: p?.umbra, boxShadow: `0 -2px 18px -4px ${b}, inset 0 1px 0 ${b}` }} />
					<div className="absolute left-3 top-3 flex items-center gap-1.5">
						<span className="size-3 rounded-full" style={{ boxShadow: `inset 0 0 0 1.5px ${a}` }} />
						<span className="h-1.5 w-10 rounded-full" style={{ background: p?.silver, opacity: 0.8 }} />
					</div>
					<div className="absolute left-1/2 top-[38px] h-3 w-[60%] -translate-x-1/2 rounded-[4px]" style={{ background: p?.umbra2, boxShadow: `inset 0 0 0 1px ${p?.line}` }} />
					{active && (
						<motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={spring.bouncy} className="absolute right-2 top-2 grid size-5 place-items-center rounded-full bg-corona text-void">
							<Check size={11} strokeWidth={3} />
						</motion.span>
					)}
				</div>
				<div className="flex items-center justify-between bg-umbra-2 px-3 py-2">
					<span className="truncate text-[12.5px] font-medium text-corona">{t.name}</span>
					{!t.builtIn && <span className="text-[11px] text-mute">Yours</span>}
				</div>
			</motion.button>
		</motion.li>
	);
}

export default function ThemeStudio({ open, onClose }: { open: boolean; onClose: () => void }) {
	const st = useStore((s) => s.settings);
	const custom = useStore((s) => s.customThemes);
	const set = useStore((s) => s.setSettings);
	const saveTheme = useStore((s) => s.saveTheme);
	const removeTheme = useStore((s) => s.removeTheme);
	const [name, setName] = useState("");
	const all = [...PRESET_THEMES, ...custom];
	const current = all.find((t) => t.id === st.themeId);
	// Editing a built-in theme turns it into an unsaved custom one.
	const edit = (patch: Partial<Settings>) => set({ ...patch, themeId: current?.builtIn ? "unsaved" : st.themeId });
	const apply = (t: ThemeDef) => set({ ...t.values, themeId: t.id });

	const save = (asNew: boolean) => {
		const base = !asNew && current && !current.builtIn ? current : null;
		const t: ThemeDef = { id: base?.id || `custom-${Math.random().toString(36).slice(2, 9)}`, name: (name.trim() || base?.name || `${current?.name || "Custom"} copy`).slice(0, 40), values: themeFromSettings(useStore.getState().settings) };
		saveTheme(t);
		set({ themeId: t.id });
		setName("");
		toast(base ? `Saved ${t.name}` : `Saved as ${t.name}`, { kind: "success" });
	};
	const importTheme = () => {
		const input = document.createElement("input");
		input.type = "file";
		input.accept = "application/json,.json";
		input.onchange = async () => {
			const f = input.files?.[0];
			if (!f) return;
			try {
				const t = parseThemeFile(await f.text());
				saveTheme(t);
				apply(t);
				toast(`Imported ${t.name}`, { kind: "success" });
			} catch (e) {
				toast(`Couldn't import the theme. ${(e as Error).message}`, { kind: "error" });
			}
		};
		input.click();
	};
	const exportTheme = () => {
		const t: ThemeDef = { id: "export", name: current?.name || "Custom", values: themeFromSettings(st) };
		downloadFile(`equinox-theme-${t.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.json`, themeFile(t), "application/json");
	};
	const btn = "flex h-8 items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 text-[12.5px] text-silver hairline transition-colors hover:bg-umbra-2 hover:text-corona disabled:opacity-40";

	return (
		<Sheet
			open={open}
			onClose={onClose}
			title="Theme Studio"
			icon={Palette}
			width={940}
			actions={
				<div className="mr-1 flex gap-1.5">
					<button className={btn} onClick={importTheme}>
						<Upload size={13} /> Import
					</button>
					<button className={btn} onClick={exportTheme}>
						<Download size={13} /> Export
					</button>
				</div>
			}
		>
			<div className="grid min-h-full gap-0 md:grid-cols-[1fr_320px]">
				<div className="p-5">
					<motion.ul variants={stagger(0.03)} initial="hidden" animate="show" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
						{all.map((t) => (
							<Swatch key={t.id} t={t} active={st.themeId === t.id} onPick={() => apply(t)} />
						))}
					</motion.ul>
					<AnimatePresence>
						{st.themeId === "unsaved" && (
							<motion.p initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-4 text-[12.5px] text-mute">
								You've changed a built-in theme. Save it to keep it as your own.
							</motion.p>
						)}
					</AnimatePresence>
					<div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-5">
						<input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder={current && !current.builtIn ? current.name : "Name your theme"} aria-label="Theme name" className="h-8 w-56 rounded-[var(--radius-sm)] bg-umbra-2 px-2.5 text-[12.5px] outline-none hairline focus:bg-penumbra" />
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
									removeTheme(current.id);
									apply(PRESET_THEMES[0]);
									toast(`Deleted ${current.name}`);
								}}
							>
								<Trash2 size={13} /> Delete
							</button>
						)}
					</div>
					<div className="mt-6 flex items-center gap-4 rounded-[var(--radius-md)] bg-void p-4 hairline">
						<Logo size={40} glow />
						<div className="min-w-0 flex-1">
							<p className="text-[15px] font-semibold tracking-[-0.02em] text-corona">Every change shows across Shirasaya right away</p>
							<p className="mt-1 text-[12.5px] leading-relaxed text-silver">Themes hold colours, scene, font, tab and toolbar style, and motion. Search, privacy and shortcuts are never part of a theme.</p>
						</div>
					</div>
				</div>
				<aside className="border-line bg-umbra-2/40 p-5 md:border-l">
					<h3 className="mb-3 text-[12.5px] font-medium text-silver">Colours</h3>
					<div className="grid grid-cols-2 gap-x-3 gap-y-2">
						{PAL_LABELS.map(([k, label]) => (
							<label key={k} className="flex items-center gap-2 text-[12px] text-silver">
								<input type="color" value={st.palette[k]} onChange={(e) => edit({ palette: { ...st.palette, [k]: e.target.value } })} aria-label={label} className="h-6 w-7 shrink-0 cursor-pointer rounded border-0 bg-transparent" />
								<span className="truncate">{label}</span>
							</label>
						))}
						<label className="flex items-center gap-2 text-[12px] text-silver">
							<input type="color" value={st.accentA} onChange={(e) => edit({ accentA: e.target.value })} aria-label="Accent" className="h-6 w-7 cursor-pointer rounded border-0 bg-transparent" />
							Accent
						</label>
						<label className="flex items-center gap-2 text-[12px] text-silver">
							<input type="color" value={st.accentB} onChange={(e) => edit({ accentB: e.target.value })} aria-label="Highlight" className="h-6 w-7 cursor-pointer rounded border-0 bg-transparent" />
							Highlight
						</label>
					</div>
					<div className="mt-3 flex items-center justify-between text-[12.5px] text-silver">
						Light theme
						<Switch label="Light theme" checked={st.light} onChange={(v) => edit({ light: v })} />
					</div>
					<h3 className="mb-2 mt-6 text-[12.5px] font-medium text-silver">Scene and type</h3>
					<div className="flex flex-col gap-2.5">
						<Select label="Scene" value={st.scene} onChange={(v) => edit({ scene: v })} options={[{ value: "eventhorizon", label: "Event Horizon" }, { value: "singularity", label: "Singularity" }, { value: "void", label: "Void" }, { value: "accretion", label: "Accretion" }, { value: "celestial", label: "Celestial" }, { value: "horizon", label: "Horizon" }, { value: "orbit", label: "Orbit" }, { value: "minimal", label: "Minimal" }, { value: "custom", label: "Custom" }]} />
						<Segmented label="Font" value={st.font} onChange={(v) => edit({ font: v })} options={[{ value: "geist", label: "Geist" }, { value: "system", label: "System" }, { value: "mono", label: "Mono" }, { value: "serif", label: "Serif" }]} />
						<Segmented label="Tabs" value={st.tabStyle} onChange={(v) => edit({ tabStyle: v })} options={[{ value: "pill", label: "Pill" }, { value: "line", label: "Underline" }, { value: "minimal", label: "Minimal" }]} />
						<Segmented label="Toolbar" value={st.toolbarStyle} onChange={(v) => edit({ toolbarStyle: v })} options={[{ value: "solid", label: "Solid" }, { value: "glass", label: "Glass" }]} />
					</div>
					<h3 className="mb-2 mt-6 text-[12.5px] font-medium text-silver">Motion</h3>
					<div className="flex flex-col gap-3 text-[12px] text-mute">
						<label className="flex flex-col gap-1">
							Animation intensity
							<Slider label="Animation intensity" value={st.motionIntensity} max={1.5} onChange={(v) => edit({ motionIntensity: v })} format={(v) => `${Math.round(v * 100)}%`} />
						</label>
						<label className="flex flex-col gap-1">
							Transition speed
							<Slider label="Transition speed" min={0.5} max={2} step={0.1} value={st.transitionSpeed} onChange={(v) => edit({ transitionSpeed: v })} format={(v) => `${v.toFixed(1)}x`} />
						</label>
						<Segmented label="Hover effects" value={st.hoverEffects} onChange={(v) => edit({ hoverEffects: v })} options={[{ value: "full", label: "Full" }, { value: "subtle", label: "Subtle" }, { value: "off", label: "Off" }]} />
					</div>
				</aside>
			</div>
		</Sheet>
	);
}

// First-run setup: three short steps (what Shirasaya is, your look and comfort settings, shortcuts), then out of the way.
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { useStore, GRAPHICS_PRESETS } from "../state/store";
import { Logo } from "./ui/Logo";
import { Kbd, Segmented, Switch } from "./ui/primitives";
import { PRESET_THEMES } from "../lib/themes";
import { useWidgets } from "../home/widgetState";

// Four of the starter themes; the Workshop has all fifteen.
const STARTERS = ["original", "sakura-night", "tamahagane", "washi"];
import { deviceProfile } from "../lib/perf";
import { SEARCH_ENGINES } from "../lib/url";
import { spring } from "../lib/motion";

export function Onboarding() {
	const [step, setStep] = useState(0);
	const settings = useStore((s) => s.settings);
	const set = useStore((s) => s.setSettings);
	const rec = deviceProfile().recommended;
	const finish = () => set({ onboarded: true });
	const widgetsOpen = useWidgets((w) => w.open);
	const steps = [
		{
			title: "Welcome to Shirasaya",
			body: (
				<>
					<p>Shirasaya opens websites through its server, inside tabs in this page. Your tabs, history and settings stay in this browser.</p>
					<p className="mt-2 text-mute">It isn't a VPN or an anonymity tool: sites you visit, the server's host and your network can still see your activity.</p>
				</>
			),
		},
		{
			title: "Set it up",
			body: (
				<div className="flex flex-col gap-4">
					<div>
						<p className="mb-2">Look</p>
						<div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Theme">
							{STARTERS.map((id) => {
								const t = PRESET_THEMES.find((x) => x.id === id)!;
								const p = t.values.palette!;
								const on = settings.themeId === id;
								return (
									<button key={id} role="radio" aria-checked={on} onClick={() => set({ ...t.values, themeId: id })} className={`overflow-hidden rounded-[var(--radius-sm)] text-left transition-shadow ${on ? "shadow-[0_0_0_2px_var(--color-corona)]" : "shadow-[0_0_0_1px_var(--color-line)]"}`}>
										<span className="block h-8" style={{ background: `linear-gradient(135deg, ${p.void} 40%, ${t.values.accentA} 140%)` }} />
										<span className="block truncate bg-umbra-2 px-1.5 py-1 text-[length:calc(11px*var(--text,1))]">{t.name}</span>
									</button>
								);
							})}
						</div>
					</div>
					<div className="flex items-center justify-between gap-4">
						<span>Wallpaper</span>
						<Segmented
							label="Wallpaper"
							value={settings.wallpaper.id === "scene" ? "scene" : settings.wallpaper.still ? "still" : "video"}
							onChange={(v) => set({ wallpaper: { ...settings.wallpaper, id: v === "scene" ? "scene" : settings.wallpaper.id === "scene" ? "shirasaya" : settings.wallpaper.id, still: v === "still" } })}
							options={[
								{ value: "video", label: "Moving" },
								{ value: "still", label: "Still" },
								{ value: "scene", label: "Black hole" },
							]}
						/>
					</div>
					<div className="flex items-center justify-between gap-4">
						<span>Widgets on the home page</span>
						<Switch label="Widgets on the home page" checked={widgetsOpen} onChange={(v) => useWidgets.getState().set({ open: v })} />
					</div>
					<div className="flex items-center justify-between gap-4">
						<span>Text size</span>
						<Segmented label="Text size" value={String(settings.textScale) as "1"} onChange={(v) => set({ textScale: Number(v) })} options={[{ value: "1" as "1", label: "Default" }, { value: "1.15" as "1", label: "Larger" }, { value: "1.3" as "1", label: "Largest" }]} />
					</div>
					<div className="flex items-center justify-between gap-4">
						<span>High contrast</span>
						<Switch label="High contrast" checked={settings.contrast === "high"} onChange={(v) => set({ contrast: v ? "high" : "system" })} />
					</div>
					<div className="flex items-center justify-between gap-4">
						<span>Search with</span>
						<select value={settings.searchEngine} onChange={(e) => set({ searchEngine: e.target.value as never })} aria-label="Search engine" className="h-8 rounded-[var(--radius-sm)] border border-line bg-umbra-2 px-2 text-[length:calc(12.5px*var(--text,1))]">
							{Object.entries(SEARCH_ENGINES).map(([k, v]) => (
								<option key={k} value={k}>
									{v.name}
								</option>
							))}
						</select>
					</div>
					<div className="flex items-center justify-between gap-4">
						<span>
							Graphics <span className="text-mute">(recommended: {rec})</span>
						</span>
						<Segmented label="Graphics" value={settings.graphics.preset === "custom" ? rec : settings.graphics.preset} onChange={(v) => set({ graphics: { ...GRAPHICS_PRESETS[v] } })} options={[{ value: "performance", label: "Performance" }, { value: "balanced", label: "Balanced" }, { value: "quality", label: "Quality" }]} />
					</div>
				</div>
			),
		},
		{
			title: "Move fast",
			body: (
				<ul className="flex flex-col gap-2">
					<li className="flex justify-between">Command palette <Kbd combo="mod+k" /></li>
					<li className="flex justify-between">New tab <Kbd combo={settings.keybinds.newTab} /></li>
					<li className="flex justify-between">Close tab <Kbd combo={settings.keybinds.closeTab} /></li>
					<li className="flex justify-between">New private tab <Kbd combo={settings.keybinds.privateTab} /></li>
					<li className="text-mute">Right-click tabs and shortcuts for more options.</li>
				</ul>
			),
		},
	];
	const s = steps[step];
	return (
		<motion.div className="fixed inset-0 z-[95] grid place-items-center p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
			<div className="absolute inset-0 bg-void/70 backdrop-blur-[3px]" />
			<motion.div role="dialog" aria-label={s.title} initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1, transition: spring.soft }} className="lg relative max-h-[calc(100dvh-32px)] w-full max-w-md overflow-y-auto rounded-[var(--radius-lg)] border border-line bg-umbra p-6 shadow-2xl">
				<Logo size={34} glow />
				<AnimatePresence mode="wait">
					<motion.div key={step} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }} transition={{ duration: 0.2 }}>
						<h2 className="mt-4 text-[length:calc(18px*var(--text,1))] font-medium tracking-[-0.01em]">{s.title}</h2>
						<div className="mt-3 text-[length:calc(13px*var(--text,1))] leading-relaxed text-silver">{s.body}</div>
					</motion.div>
				</AnimatePresence>
				<div className="mt-6 flex items-center gap-2">
					<div className="flex flex-1 gap-1.5" aria-label={`Step ${step + 1} of ${steps.length}`}>
						{steps.map((_, i) => (
							<span key={i} className={`h-1 rounded-full transition-all duration-300 ${i === step ? "equinox-line w-5" : "w-1.5 bg-line"}`} />
						))}
					</div>
					<button onClick={finish} className="h-8 px-3 text-[length:calc(12.5px*var(--text,1))] text-mute hover:text-corona">
						Skip
					</button>
					<button autoFocus onClick={() => (step < steps.length - 1 ? setStep(step + 1) : finish())} className="h-8 rounded-[var(--radius-sm)] bg-corona px-4 text-[length:calc(13px*var(--text,1))] font-medium text-void hover:bg-white">
						{step < steps.length - 1 ? "Next" : "Start browsing"}
					</button>
				</div>
			</motion.div>
		</motion.div>
	);
}

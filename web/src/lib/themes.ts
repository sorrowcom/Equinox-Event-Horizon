// Theme Studio data: preset themes, which settings a theme carries, and validation for imports.
// A theme is plain data. Imports are parsed as JSON and every value is checked against a fixed
// schema, so a theme file can never run code or inject CSS.
import type { Settings } from "../state/store";

export type Palette = { void: string; umbra: string; umbra2: string; penumbra: string; line: string; mute: string; silver: string; corona: string };

/** The settings a theme stores. Everything else (search engine, privacy, keybinds) is never touched by a theme. */
export const THEME_KEYS = [
	"palette",
	"light",
	"accentA",
	"accentB",
	"scene",
	"sceneCustom",
	"font",
	"tabStyle",
	"toolbarStyle",
	"density",
	"shortcutStyle",
	"trail",
	"motionIntensity",
	"hoverEffects",
	"transitionSpeed",
	"introStyle",
] as const satisfies readonly (keyof Settings)[];
export type ThemeValues = Pick<Settings, (typeof THEME_KEYS)[number]>;
export type ThemeDef = { id: string; name: string; builtIn?: boolean; values: Partial<ThemeValues> };

const dark = (p: Partial<Palette> = {}): Palette => ({
	void: "#050506",
	umbra: "#0c0c0f",
	umbra2: "#121216",
	penumbra: "#1a1a1f",
	line: "#26262c",
	mute: "#74747e",
	silver: "#c4c4cc",
	corona: "#f4f4f6",
	...p,
});

export const DEFAULT_PALETTE = dark();

export const PRESET_THEMES: ThemeDef[] = [
	{ id: "original", name: "Shirasaya Original", builtIn: true, values: { palette: dark(), light: false, accentA: "#c9ccd4", accentB: "#ffffff", scene: "eventhorizon", font: "geist" } },
	{
		id: "obsidian",
		name: "Obsidian",
		builtIn: true,
		values: { palette: dark({ void: "#000000", umbra: "#070708", umbra2: "#0c0c0e", penumbra: "#141417", line: "#1f1f23" }), light: false, accentA: "#8f949e", accentB: "#d9dbe0", scene: "eventhorizon", font: "geist" },
	},
	{
		id: "midnight",
		name: "Midnight",
		builtIn: true,
		values: {
			palette: dark({ void: "#03050c", umbra: "#080c18", umbra2: "#0d1322", penumbra: "#141b2d", line: "#1e2740", mute: "#6c7896", silver: "#b8c2da", corona: "#eef2fb" }),
			light: false,
			accentA: "#7f9cff",
			accentB: "#c9d6ff",
			scene: "orbit",
			font: "geist",
		},
	},
	{
		id: "platinum",
		name: "Platinum",
		builtIn: true,
		values: {
			palette: { void: "#e6e7eb", umbra: "#f3f4f6", umbra2: "#fbfbfc", penumbra: "#e0e2e7", line: "#cdd0d7", mute: "#6f7480", silver: "#353943", corona: "#0f1115" },
			light: true,
			accentA: "#6b7385",
			accentB: "#1c2029",
			scene: "minimal",
			font: "geist",
		},
	},
	{
		id: "eclipse",
		name: "Eclipse",
		builtIn: true,
		values: { palette: dark({ void: "#060505", umbra: "#0e0c0b", umbra2: "#141110", penumbra: "#1d1917", line: "#2b2522", mute: "#80766f", silver: "#d2c8bf", corona: "#fbf4ec" }), light: false, accentA: "#f2c48d", accentB: "#fff1dc", scene: "eventhorizon", font: "geist" },
	},
	{
		id: "celestial",
		name: "Celestial",
		builtIn: true,
		values: { palette: dark({ void: "#05040a", umbra: "#0c0a15", umbra2: "#12101e", penumbra: "#1a1729", line: "#28243b", mute: "#7a7494", silver: "#c6c0dc", corona: "#f3f0fb" }), light: false, accentA: "#a99ae8", accentB: "#e6e0ff", scene: "celestial", font: "geist" },
	},
	{
		id: "aurora",
		name: "Aurora",
		builtIn: true,
		values: { palette: dark({ void: "#030807", umbra: "#08100e", umbra2: "#0d1714", penumbra: "#13201c", line: "#1c2f29", mute: "#6c8a80", silver: "#bcd6cd", corona: "#effaf6" }), light: false, accentA: "#5fe0b8", accentB: "#c2f7e8", scene: "horizon", font: "geist" },
	},
	{
		id: "monochrome",
		name: "Monochrome",
		builtIn: true,
		values: { palette: dark({ void: "#000000", umbra: "#0a0a0a", umbra2: "#111111", penumbra: "#1a1a1a", line: "#2a2a2a", mute: "#7a7a7a", silver: "#cfcfcf", corona: "#ffffff" }), light: false, accentA: "#9a9a9a", accentB: "#ffffff", scene: "minimal", font: "mono" },
	},
	{
		id: "singularity",
		name: "Singularity",
		builtIn: true,
		values: { palette: dark({ void: "#040302", umbra: "#0c0907", umbra2: "#130f0b", penumbra: "#1c1611", line: "#2c231b", mute: "#857563", silver: "#d8c9b8", corona: "#fff6ec" }), light: false, accentA: "#ff9d5c", accentB: "#ffe0b8", scene: "singularity", font: "geist" },
	},
];

/* ---------------- Validation ---------------- */

const HEX = /^#[0-9a-f]{6}$/i;
const ENUMS: Record<string, readonly string[]> = {
	scene: ["eventhorizon", "singularity", "void", "accretion", "celestial", "horizon", "orbit", "minimal", "custom", "image"],
	font: ["geist", "mono", "system", "serif"],
	tabStyle: ["pill", "line", "minimal"],
	toolbarStyle: ["solid", "glass"],
	density: ["compact", "comfortable"],
	shortcutStyle: ["tiles", "minimal"],
	hoverEffects: ["full", "subtle", "off"],
	introStyle: ["cinematic", "short"],
};
const CURSOR_MODES = ["particles", "comet", "ribbon", "glow", "orbit", "stardust", "minimal", "off"];
const SCENE_BASES = ["horizon", "orbit", "celestial"];

const num = (v: unknown, min: number, max: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : undefined);
const hex = (v: unknown) => (typeof v === "string" && HEX.test(v) ? v.toLowerCase() : undefined);

/** Keeps only known keys with valid values. Throws with a readable message if nothing usable remains. */
export function sanitizeThemeValues(raw: unknown): Partial<ThemeValues> {
	if (!raw || typeof raw !== "object") throw new Error("The theme has no settings.");
	const r = raw as Record<string, unknown>;
	const out: Partial<ThemeValues> = {};
	if (r.palette && typeof r.palette === "object") {
		const p = r.palette as Record<string, unknown>;
		const pal: Partial<Palette> = {};
		for (const k of Object.keys(DEFAULT_PALETTE) as (keyof Palette)[]) {
			const c = hex(p[k]);
			if (c) pal[k] = c;
		}
		if (Object.keys(pal).length === 8) out.palette = pal as Palette;
	}
	if (typeof r.light === "boolean") out.light = r.light;
	for (const k of ["accentA", "accentB"] as const) {
		const c = hex(r[k]);
		if (c) out[k] = c;
	}
	for (const [k, allowed] of Object.entries(ENUMS)) {
		if (typeof r[k] === "string" && allowed.includes(r[k] as string)) (out as Record<string, unknown>)[k] = r[k];
	}
	const mi = num(r.motionIntensity, 0, 1.5);
	if (mi !== undefined) out.motionIntensity = mi;
	const ts = num(r.transitionSpeed, 0.5, 2);
	if (ts !== undefined) out.transitionSpeed = ts;
	if (r.sceneCustom && typeof r.sceneCustom === "object") {
		const c = r.sceneCustom as Record<string, unknown>;
		if (typeof c.base === "string" && SCENE_BASES.includes(c.base)) {
			out.sceneCustom = {
				base: c.base as Settings["sceneCustom"]["base"],
				colorA: hex(c.colorA) || "#c9ccd4",
				colorB: hex(c.colorB) || "#ffffff",
				particles: num(c.particles, 0, 1) ?? 0.6,
				speed: num(c.speed, 0, 2) ?? 1,
				glow: num(c.glow, 0, 1.5) ?? 1,
				stars: num(c.stars, 0, 1) ?? 0.7,
			};
		}
	}
	if (r.trail && typeof r.trail === "object") {
		const t = r.trail as Record<string, unknown>;
		if (typeof t.mode === "string" && CURSOR_MODES.includes(t.mode)) {
			out.trail = {
				mode: t.mode as Settings["trail"]["mode"],
				color: hex(t.color) || "#ffffff",
				density: num(t.density, 0, 1) ?? 0.6,
				length: num(t.length, 0, 1) ?? 0.5,
				speed: num(t.speed, 0, 1) ?? 0.5,
				glow: num(t.glow, 0, 1) ?? 0.6,
				opacity: num(t.opacity, 0.1, 1) ?? 0.9,
				size: num(t.size, 0, 1) ?? 0.5,
				fade: num(t.fade, 0, 1) ?? 0.5,
			};
		}
	}
	if (!Object.keys(out).length) throw new Error("None of the theme's settings were recognised.");
	return out;
}

/** Parses an exported theme file. Accepts at most 64 KB of JSON. */
export function parseThemeFile(text: string): ThemeDef {
	if (text.length > 65_536) throw new Error("The file is too large to be an Shirasaya theme.");
	let data: unknown;
	try {
		data = JSON.parse(text);
	} catch {
		throw new Error("The file isn't valid JSON.");
	}
	const d = data as { equinoxTheme?: unknown; name?: unknown; values?: unknown };
	if (!d || d.equinoxTheme !== 1) throw new Error("This isn't an Shirasaya theme file.");
	const name = typeof d.name === "string" && d.name.trim() ? d.name.trim().slice(0, 40) : "Imported theme";
	return { id: `custom-${Math.random().toString(36).slice(2, 9)}`, name, values: sanitizeThemeValues(d.values) };
}

export function themeFile(t: ThemeDef) {
	return JSON.stringify({ equinoxTheme: 1, name: t.name, values: t.values }, null, 2);
}

export function themeFromSettings(s: Settings): Partial<ThemeValues> {
	return Object.fromEntries(THEME_KEYS.map((k) => [k, structuredClone(s[k])])) as Partial<ThemeValues>;
}

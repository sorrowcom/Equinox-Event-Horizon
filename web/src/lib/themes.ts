// Theme data for the Workshop: preset themes, which settings a theme carries, and validation for imports.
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
	"corner",
	"surface",
	"glass",
	"sounds",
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
	// Shirasaya's own set: drawn from the blade, the blossom and the workshop around them.
	{
		id: "sakura-night",
		name: "Sakura Night",
		builtIn: true,
		values: { palette: dark({ void: "#070506", umbra: "#0e0a0c", umbra2: "#141013", penumbra: "#1c1619", line: "#2b2226", mute: "#8a7a81", silver: "#e0cfd6", corona: "#fff5f8" }), light: false, accentA: "#f2b8c9", accentB: "#ffe4ec", font: "geist", corner: 1.25, surface: "liquid", sounds: "soft" },
	},
	{
		id: "sumi-ink",
		name: "Sumi Ink",
		builtIn: true,
		values: { palette: dark({ void: "#0b0b0a", umbra: "#121211", umbra2: "#181816", penumbra: "#20201d", line: "#302f2b", mute: "#8b897f", silver: "#d6d3c8", corona: "#f6f3ea" }), light: false, accentA: "#a9a597", accentB: "#ece8dc", font: "serif", corner: 0.4, surface: "solid", sounds: "wood" },
	},
	{
		id: "tamahagane",
		name: "Tamahagane",
		builtIn: true,
		values: { palette: dark({ void: "#04060a", umbra: "#0a0e15", umbra2: "#10151e", penumbra: "#171d28", line: "#232b39", mute: "#738096", silver: "#c3cddb", corona: "#f1f5fa" }), light: false, accentA: "#9fb4cc", accentB: "#e2ebf5", font: "geist", corner: 0.7, surface: "liquid", glass: { blur: 32, tint: 0.5 }, sounds: "glass" },
	},
	{
		id: "washi",
		name: "Washi",
		builtIn: true,
		values: {
			palette: { void: "#ece8e0", umbra: "#f6f3ed", umbra2: "#fbf9f5", penumbra: "#e4dfd5", line: "#d3ccc0", mute: "#7a7266", silver: "#3b362f", corona: "#14110d" },
			light: true,
			accentA: "#8c6f4a",
			accentB: "#2a241c",
			font: "serif",
			corner: 1.1,
			surface: "solid",
			sounds: "wood",
		},
	},
	{
		id: "urushi",
		name: "Urushi",
		builtIn: true,
		values: { palette: dark({ void: "#050303", umbra: "#0d0807", umbra2: "#140c0b", penumbra: "#1d1210", line: "#2e1c19", mute: "#8e7470", silver: "#e2cfcb", corona: "#fff4f1" }), light: false, accentA: "#d9452b", accentB: "#ffb7a6", font: "geist", corner: 0.9, surface: "liquid", sounds: "wood" },
	},
	{
		id: "kintsugi",
		name: "Kintsugi",
		builtIn: true,
		values: { palette: dark({ void: "#060504", umbra: "#0d0b09", umbra2: "#13100d", penumbra: "#1b1712", line: "#2b241b", mute: "#877b69", silver: "#dccfb9", corona: "#fdf6e8" }), light: false, accentA: "#d6b26a", accentB: "#f5e2b3", font: "serif", corner: 1, surface: "liquid", sounds: "glass" },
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
	surface: ["liquid", "solid"],
	sounds: ["off", "soft", "glass", "wood"],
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
	const corner = num(r.corner, 0, 2);
	if (corner !== undefined) out.corner = corner;
	if (r.glass && typeof r.glass === "object") {
		const g = r.glass as Record<string, unknown>;
		out.glass = { blur: num(g.blur, 0, 40) ?? 26, tint: num(g.tint, 0.1, 0.9) ?? 0.42 };
	}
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
	if (text.length > 65_536) throw new Error("The file is too large to be a Shirasaya theme.");
	let data: unknown;
	try {
		data = JSON.parse(text);
	} catch {
		throw new Error("The file isn't valid JSON.");
	}
	// Files from before the rename say "equinoxTheme"; both are read.
	const d = data as { shirasayaTheme?: unknown; equinoxTheme?: unknown; name?: unknown; values?: unknown };
	if (!d || (d.shirasayaTheme !== 1 && d.equinoxTheme !== 1)) throw new Error("This isn't a Shirasaya theme file.");
	const name = typeof d.name === "string" && d.name.trim() ? d.name.trim().slice(0, 40) : "Imported theme";
	return { id: `custom-${Math.random().toString(36).slice(2, 9)}`, name, values: sanitizeThemeValues(d.values) };
}

export function themeFile(t: ThemeDef) {
	return JSON.stringify({ shirasayaTheme: 1, name: t.name, values: t.values }, null, 2);
}

export function themeFromSettings(s: Settings): Partial<ThemeValues> {
	return Object.fromEntries(THEME_KEYS.map((k) => [k, structuredClone(s[k])])) as Partial<ThemeValues>;
}

/* ---------------- Share codes ---------------- */

// A share code is the theme's JSON, compressed and written in URL-safe base64 behind a version
// prefix, so it fits in a chat message. Reading one goes through the same validation as a file.
const CODE_PREFIX = "SHR1.";
const MAX_CODE = 8192;

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream, limit = Infinity) {
	const reader = new Blob([bytes as BlobPart]).stream().pipeThrough(stream).getReader();
	const parts: Uint8Array[] = [];
	let size = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		size += value.length;
		if (size > limit) {
			await reader.cancel();
			throw new Error("That code is too large to be a Shirasaya theme.");
		}
		parts.push(value);
	}
	const out = new Uint8Array(size);
	let at = 0;
	for (const p of parts) {
		out.set(p, at);
		at += p.length;
	}
	return out;
}

export async function themeCode(t: ThemeDef): Promise<string> {
	const raw = new TextEncoder().encode(JSON.stringify({ n: t.name, v: t.values }));
	const packed = await pipe(raw, new CompressionStream("deflate-raw"));
	let bin = "";
	for (const b of packed) bin += String.fromCharCode(b);
	return CODE_PREFIX + btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function parseThemeCode(input: string): Promise<ThemeDef> {
	const code = input.trim();
	if (!code.startsWith(CODE_PREFIX)) throw new Error("That isn't a Shirasaya theme code. Codes start with SHR1.");
	if (code.length > MAX_CODE) throw new Error("That code is too long to be a Shirasaya theme.");
	let bytes: Uint8Array;
	try {
		const b64 = code.slice(CODE_PREFIX.length).replace(/-/g, "+").replace(/_/g, "/");
		bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
	} catch {
		throw new Error("The code is damaged. Copy it again, all of it.");
	}
	let data: { n?: unknown; v?: unknown };
	try {
		data = JSON.parse(new TextDecoder().decode(await pipe(bytes, new DecompressionStream("deflate-raw"), 65_536)));
	} catch (e) {
		throw e instanceof Error && e.message.includes("too large") ? e : new Error("The code is damaged. Copy it again, all of it.");
	}
	const name = typeof data.n === "string" && data.n.trim() ? data.n.trim().slice(0, 40) : "Shared theme";
	return { id: `custom-${Math.random().toString(36).slice(2, 9)}`, name, values: sanitizeThemeValues(data.v) };
}

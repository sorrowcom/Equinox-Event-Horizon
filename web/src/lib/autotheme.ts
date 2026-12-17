// Auto theme: reads a wallpaper's colours and builds a theme around them. The wallpaper is drawn
// small onto a canvas (its still, or a frame of the video), and two things are measured: how bright
// it is overall, which decides a light or dark theme, and its most vivid colour, which becomes the
// accent and tints the greys. A colourless wallpaper (like the default) gives a neutral steel theme.
import type { Wallpaper } from "./wallpapers";
import type { Palette, ThemeValues } from "./themes";

type HSL = { h: number; s: number; l: number };

function rgbToHsl(r: number, g: number, b: number): HSL {
	r /= 255;
	g /= 255;
	b /= 255;
	const max = Math.max(r, g, b);
	const min = Math.min(r, g, b);
	const l = (max + min) / 2;
	if (max === min) return { h: 0, s: 0, l };
	const d = max - min;
	const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
	const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
	return { h: h * 60, s, l };
}

export function hslHex({ h, s, l }: HSL) {
	const k = (n: number) => (n + h / 30) % 12;
	const a = s * Math.min(l, 1 - l);
	const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
	return "#" + [f(0), f(8), f(4)].map((x) => Math.round(Math.max(0, Math.min(1, x)) * 255).toString(16).padStart(2, "0")).join("");
}

/** Measures overall lightness and the most vivid colour of an image's pixels (RGBA bytes). */
export function measure(px: Uint8ClampedArray) {
	let lum = 0;
	let n = 0;
	// Vivid colours vote by hue in 24 buckets, weighted by how saturated and how visible they are.
	const votes = new Array(24).fill(0);
	const sat = new Array(24).fill(0);
	for (let i = 0; i < px.length; i += 4) {
		if (px[i + 3] < 128) continue;
		const c = rgbToHsl(px[i], px[i + 1], px[i + 2]);
		lum += c.l;
		n++;
		const w = c.s * (1 - Math.abs(c.l - 0.5) * 2);
		if (w < 0.08) continue;
		const b = Math.floor(c.h / 15) % 24;
		votes[b] += w;
		sat[b] += c.s * w;
	}
	const best = votes.indexOf(Math.max(...votes));
	const vivid = votes[best] > n * 0.02 ? { h: best * 15 + 7.5, s: Math.min(0.85, sat[best] / votes[best]) } : null;
	return { lightness: n ? lum / n : 0, vivid };
}

/** The theme values for a measured wallpaper. */
export function themeFromMeasure(m: ReturnType<typeof measure>): Partial<ThemeValues> {
	const h = m.vivid?.h ?? 215;
	const tint = m.vivid ? Math.min(0.35, m.vivid.s * 0.4) : 0.06;
	const light = m.lightness > 0.62;
	const at = (l: number, s = tint) => hslHex({ h, s, l });
	const palette: Palette = light
		? { void: at(0.9), umbra: at(0.95), umbra2: at(0.98), penumbra: at(0.87), line: at(0.8), mute: at(0.45, tint * 0.6), silver: at(0.22, tint * 0.6), corona: at(0.07, tint * 0.5) }
		: { void: at(0.025), umbra: at(0.05), umbra2: at(0.075), penumbra: at(0.105), line: at(0.16), mute: at(0.5, tint * 0.6), silver: at(0.8, tint * 0.5), corona: at(0.96, tint * 0.4) };
	const accentA = m.vivid ? hslHex({ h, s: Math.max(0.45, m.vivid.s), l: light ? 0.4 : 0.7 }) : light ? "#5b6170" : "#c9ccd4";
	const accentB = m.vivid ? hslHex({ h, s: Math.max(0.35, m.vivid.s * 0.8), l: light ? 0.2 : 0.88 }) : light ? "#1c2029" : "#ffffff";
	return { palette, light, accentA, accentB, surface: light ? "solid" : "liquid" };
}

function load(src: string, video: boolean): Promise<CanvasImageSource> {
	return new Promise((res, rej) => {
		if (video) {
			const v = document.createElement("video");
			v.muted = true;
			v.preload = "auto";
			v.src = src;
			v.onloadeddata = () => {
				v.currentTime = Math.min(2, (v.duration || 4) / 2);
			};
			v.onseeked = () => res(v);
			v.onerror = () => rej(new Error("The video couldn't be read in this browser."));
		} else {
			const i = new Image();
			i.onload = () => res(i);
			i.onerror = () => rej(new Error("The image couldn't be read."));
			i.src = src;
		}
	});
}

/** Builds a theme from a wallpaper: its still if it has one, otherwise a frame of the video. */
export async function themeFromWallpaper(wp: Wallpaper): Promise<Partial<ThemeValues>> {
	const isVideo = wp.kind === "video" && !wp.poster;
	const img = await load(wp.poster || wp.sources?.[wp.sources.length - 1]?.url || wp.url, isVideo);
	const c = document.createElement("canvas");
	c.width = 64;
	c.height = 36;
	const ctx = c.getContext("2d", { willReadFrequently: true });
	if (!ctx) throw new Error("This browser can't read images on a canvas.");
	ctx.drawImage(img, 0, 0, c.width, c.height);
	return themeFromMeasure(measure(ctx.getImageData(0, 0, c.width, c.height).data));
}

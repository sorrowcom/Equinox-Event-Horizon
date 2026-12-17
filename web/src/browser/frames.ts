// Registry of live proxied frames, so toolbar actions can reach the frame for a tab.
import type { ScramFrame } from "../proxy/engine";

type Entry = { frame: ScramFrame; el: HTMLIFrameElement };
const frames = new Map<string, Entry>();

export const registerFrame = (id: string, e: Entry) => frames.set(id, e);
export const unregisterFrame = (id: string) => frames.delete(id);
export const getFrame = (id: string) => frames.get(id);

export function frameWindow(id: string): Window | null {
	try {
		return frames.get(id)?.el.contentWindow || null;
	} catch {
		return null;
	}
}

export function stopLoading(id: string) {
	try {
		frameWindow(id)?.stop();
	} catch {}
}

/** Mutes or unmutes every media element in the tab, including ones added later. */
const muteObservers = new Map<string, MutationObserver>();
export function setMuted(id: string, muted: boolean) {
	const doc = frames.get(id)?.el.contentDocument;
	if (!doc) return;
	const apply = () => doc.querySelectorAll<HTMLMediaElement>("video, audio").forEach((m) => (m.muted = muted));
	apply();
	muteObservers.get(id)?.disconnect();
	if (muted) {
		const mo = new MutationObserver(apply);
		mo.observe(doc.documentElement, { childList: true, subtree: true });
		muteObservers.set(id, mo);
	} else muteObservers.delete(id);
}

export function hasAudio(id: string) {
	const doc = frames.get(id)?.el.contentDocument;
	if (!doc) return false;
	return [...doc.querySelectorAll<HTMLMediaElement>("video, audio")].some((m) => !m.paused && !m.muted && m.volume > 0);
}

/** Find in page, via the non-standard window.find (Chromium and Firefox). */
export function findInFrame(id: string, text: string, backwards = false): boolean | null {
	const w = frameWindow(id) as (Window & { find?: (...a: unknown[]) => boolean }) | null;
	if (!w || typeof w.find !== "function") return null;
	try {
		return w.find(text, false, backwards, true, false, false, false);
	} catch {
		return null;
	}
}

/** Page zoom for one tab (CSS zoom on the proxied document; Chromium, Safari and Firefox 126+). */
export function applyZoom(id: string, z: number) {
	try {
		const doc = frames.get(id)?.el.contentDocument;
		if (doc?.documentElement) (doc.documentElement.style as CSSStyleDeclaration & { zoom: string }).zoom = z === 1 ? "" : String(z);
	} catch {}
}

/** The largest playing (or first) video in the tab, for picture-in-picture. */
export function mainVideo(id: string): HTMLVideoElement | null {
	const doc = frames.get(id)?.el.contentDocument;
	if (!doc) return null;
	const vids = [...doc.querySelectorAll<HTMLVideoElement>("video")].filter((v) => v.readyState > 0);
	const area = (v: HTMLVideoElement) => v.clientWidth * v.clientHeight;
	// Playing videos first, then the biggest one on screen.
	return vids.sort((a, b) => Number(a.paused) - Number(b.paused) || area(b) - area(a))[0] || null;
}

export type ReaderBlock = { tag: "h1" | "h2" | "h3" | "p" | "li" | "blockquote" | "pre" | "img"; text: string; src?: string };

/**
 * Extracts readable content from the tab. Copies text only (never markup), so nothing from the page
 * can run inside Shirasaya; images keep their proxied same-origin URL.
 */
export function readerContent(id: string): { title: string; byline: string; blocks: ReaderBlock[] } | null {
	const doc = frames.get(id)?.el.contentDocument;
	if (!doc?.body) return null;
	const candidates = [doc.querySelector("article"), doc.querySelector("main"), doc.querySelector('[role="main"]'), doc.body].filter(Boolean) as HTMLElement[];
	// Prefer the candidate with the most paragraph text.
	const score = (el: HTMLElement) => [...el.querySelectorAll("p")].reduce((n, p) => n + (p.textContent?.trim().length || 0), 0);
	const root = candidates.sort((a, b) => score(b) - score(a))[0];
	const skip = "nav, aside, footer, header nav, form, script, style, noscript, iframe, svg, button, [aria-hidden=true], .ad, .ads, [role=navigation], [role=complementary]";
	const blocks: ReaderBlock[] = [];
	const walker = doc.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
	let n: Node | null = walker.currentNode;
	const origin = location.origin;
	while ((n = walker.nextNode())) {
		const el = n as HTMLElement;
		if (el.closest(skip)) continue;
		const tag = el.tagName.toLowerCase();
		if (tag === "img") {
			const src = (el as HTMLImageElement).currentSrc || (el as HTMLImageElement).src;
			if (src.startsWith(origin + "/~/") && (el as HTMLImageElement).naturalWidth > 200) blocks.push({ tag: "img", text: (el as HTMLImageElement).alt || "", src });
			continue;
		}
		if (!["h1", "h2", "h3", "p", "li", "blockquote", "pre"].includes(tag)) continue;
		// Skip containers whose text is already captured by a child block.
		if (tag !== "pre" && el.querySelector("p, h1, h2, h3, li, blockquote, pre")) continue;
		const text = (el.innerText || el.textContent || "").replace(/\s+\n/g, "\n").trim();
		if (!text || (tag === "p" && text.length < 30) || (tag === "li" && text.length < 12)) continue;
		blocks.push({ tag: tag as ReaderBlock["tag"], text: text.slice(0, 8000) });
		if (blocks.length > 600) break;
	}
	const words = blocks.reduce((w, b) => w + b.text.split(/\s+/).length, 0);
	if (words < 120) return null;
	const byline = doc.querySelector('[rel="author"], .author, [itemprop="author"]')?.textContent?.trim().slice(0, 80) || "";
	return { title: doc.title, byline, blocks };
}

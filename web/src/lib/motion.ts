// Shirasaya motion system. Every animation picks its curve, spring and duration from here, so the app
// moves with one voice. GSAP timelines use the same curves through `gsapEase`.
//
// Vocabulary:
//   ease.out     arrivals and anything the user asked for (expo out)
//   ease.inOut   scene and page changes (quart)
//   ease.in      departures (short, so they never hold the user up)
//   spring.*     direct manipulation: snappy (buttons), soft (panels), layout (reflow), press, magnetic
import type { Transition, Variants } from "motion/react";
import { useEffect, useRef } from "react";
import { useStore } from "../state/store";

export const ease = {
	out: [0.16, 1, 0.3, 1] as const,
	inOut: [0.76, 0, 0.24, 1] as const,
	in: [0.7, 0, 0.84, 0] as const,
	/** Slight overshoot for small things that pop into place (badges, checkmarks). */
	back: [0.34, 1.56, 0.64, 1] as const,
	/** Long cinematic settle used by the intro and scene changes. */
	cinematic: [0.22, 1, 0.36, 1] as const,
};

/** The same curves for GSAP (CustomEase-free equivalents). */
export const gsapEase = { out: "expo.out", inOut: "power4.inOut", in: "power3.in", back: "back.out(1.6)", cinematic: "power3.out", sine: "sine.inOut" };

export const spring = {
	snappy: { type: "spring", stiffness: 520, damping: 38, mass: 0.7 } as Transition,
	soft: { type: "spring", stiffness: 260, damping: 30 } as Transition,
	layout: { type: "spring", stiffness: 420, damping: 40, mass: 0.8 } as Transition,
	press: { type: "spring", stiffness: 700, damping: 30 } as Transition,
	magnetic: { type: "spring", stiffness: 300, damping: 18, mass: 0.6 } as Transition,
	bouncy: { type: "spring", stiffness: 480, damping: 22, mass: 0.9 } as Transition,
	gentle: { type: "spring", stiffness: 140, damping: 22 } as Transition,
};

export const dur = { instant: 0.08, fast: 0.14, base: 0.22, slow: 0.42, scene: 0.9, cinematic: 1.6 };

/** Scales a duration by the user's transition-speed setting (2 = twice as fast). */
export const timeScale = () => {
	const s = useStore.getState().settings;
	return 1 / Math.max(0.5, Math.min(2, s.transitionSpeed || 1));
};

export const fadeScale: Variants = {
	hidden: { opacity: 0, scale: 0.97, y: 4 },
	show: { opacity: 1, scale: 1, y: 0, transition: { duration: dur.base, ease: ease.out } },
	exit: { opacity: 0, scale: 0.98, y: 2, transition: { duration: dur.fast, ease: ease.in } },
};

export const menuVariants: Variants = {
	hidden: { opacity: 0, scale: 0.96, y: -4, filter: "blur(2px)" },
	show: { opacity: 1, scale: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.18, ease: ease.out, staggerChildren: 0.014 } },
	exit: { opacity: 0, scale: 0.97, transition: { duration: 0.1, ease: ease.in } },
};

export const menuItem: Variants = {
	hidden: { opacity: 0, x: -4 },
	show: { opacity: 1, x: 0, transition: { duration: 0.18, ease: ease.out } },
};

export const modal: Variants = {
	hidden: { opacity: 0, y: 18, scale: 0.975, filter: "blur(6px)" },
	show: { opacity: 1, y: 0, scale: 1, filter: "blur(0px)", transition: spring.soft },
	exit: { opacity: 0, y: 10, scale: 0.99, filter: "blur(4px)", transition: { duration: 0.16, ease: ease.in } },
};

export const stagger = (step = 0.03, delay = 0): Variants => ({
	hidden: {},
	show: { transition: { staggerChildren: step, delayChildren: delay } },
});

export const rise: Variants = {
	hidden: { opacity: 0, y: 14, filter: "blur(6px)" },
	show: { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.7, ease: ease.out } },
};

/** Quick-access tiles drop in from the horizon with a little spring. */
export const tileIn: Variants = {
	hidden: { opacity: 0, y: 16, scale: 0.86 },
	show: { opacity: 1, y: 0, scale: 1, transition: spring.bouncy },
};

export const pressable = { whileTap: { scale: 0.94 }, transition: spring.press };

export const reducedMotion = () => document.documentElement.dataset.reducedMotion === "true";

/* ---------------- Interaction hooks ---------------- */

/**
 * Magnetic pull toward the cursor, applied as a CSS transform on the element. Respects the hover
 * effects setting and reduced motion; does nothing on touch.
 */
export function useMagnetic<T extends HTMLElement>(strength = 0.3) {
	const ref = useRef<T>(null);
	useEffect(() => {
		const el = ref.current;
		if (!el) return;
		let raf = 0;
		let tx = 0;
		let ty = 0;
		let x = 0;
		let y = 0;
		const tick = () => {
			x += (tx - x) * 0.2;
			y += (ty - y) * 0.2;
			el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
			if (Math.abs(tx - x) > 0.05 || Math.abs(ty - y) > 0.05) raf = requestAnimationFrame(tick);
			else raf = 0;
		};
		const kick = () => {
			if (!raf) raf = requestAnimationFrame(tick);
		};
		const move = (e: PointerEvent) => {
			if (e.pointerType !== "mouse" || reducedMotion() || document.documentElement.dataset.hover !== "full") return;
			const r = el.getBoundingClientRect();
			tx = (e.clientX - r.left - r.width / 2) * strength;
			ty = (e.clientY - r.top - r.height / 2) * strength;
			kick();
		};
		const leave = () => {
			tx = 0;
			ty = 0;
			kick();
		};
		el.addEventListener("pointermove", move);
		el.addEventListener("pointerleave", leave);
		return () => {
			cancelAnimationFrame(raf);
			el.removeEventListener("pointermove", move);
			el.removeEventListener("pointerleave", leave);
		};
	}, [strength]);
	return ref;
}

/**
 * Cursor-following highlights. One delegated listener writes --mx/--my on whichever `.spot`
 * element is under the pointer; CSS draws the light. Cheap: no React renders, one rAF per move.
 */
export function installSpotlight() {
	let raf = 0;
	let last: PointerEvent | null = null;
	const apply = () => {
		raf = 0;
		const e = last;
		if (!e) return;
		const el = (e.target as Element | null)?.closest?.<HTMLElement>(".spot");
		if (!el) return;
		const r = el.getBoundingClientRect();
		el.style.setProperty("--mx", `${e.clientX - r.left}px`);
		el.style.setProperty("--my", `${e.clientY - r.top}px`);
	};
	const move = (e: PointerEvent) => {
		if (e.pointerType !== "mouse") return;
		last = e;
		if (!raf) raf = requestAnimationFrame(apply);
	};
	addEventListener("pointermove", move, { passive: true });
	return () => removeEventListener("pointermove", move);
}

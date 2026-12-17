// The Shirasaya wordmark (Prima Lux): the first-light mark beside SHIRASAYA in light, widely tracked
// capitals of Geist, cut in brushed metal.
//
// Entrance (one GSAP timeline): the mark turns in, the letters rise out of a mask one by one while
// the tracking closes from very wide to its resting width, then a band of light crosses the letters.
// Idle: a slow float, the light band returns every few seconds, and near the cursor each letter
// catches a highlight, leans toward the pointer and gains a little weight (Geist is variable), so
// the word seems to respond to the light. The whole word drifts slightly against the cursor.
import { useEffect, useLayoutEffect, useRef } from "react";
import gsap from "gsap";
import { Logo } from "../components/ui/Logo";
import { gsapEase, reducedMotion } from "../lib/motion";

const WORD = "SHIRASAYA";
const BASE_WEIGHT = 300;
const TRACK = "0.2em";

export function Wordmark({ play = true, className = "", size = 76 }: { play?: boolean; className?: string; size?: number }) {
	const root = useRef<HTMLDivElement>(null);

	useLayoutEffect(() => {
		const el = root.current;
		if (!el) return;
		const letters = el.querySelectorAll<HTMLSpanElement>("[data-l]");
		const mark = el.querySelector("[data-mark]");
		const word = el.querySelector("[data-word]");
		if (!play || reducedMotion()) {
			gsap.set(letters, { yPercent: 0, opacity: 1, "--shine": "-60%" });
			gsap.set(mark, { opacity: 1, scale: 1, rotate: 0 });
			gsap.set(word, { letterSpacing: TRACK });
			return;
		}
		const ctx = gsap.context(() => {
			const tl = gsap.timeline({ defaults: { ease: gsapEase.out } });
			tl.fromTo(mark, { opacity: 0, scale: 0.55, rotate: -50 }, { opacity: 1, scale: 1, rotate: 0, duration: 1.2 }, 0)
				.fromTo(word, { letterSpacing: "0.75em" }, { letterSpacing: TRACK, duration: 1.7 }, 0.05)
				.fromTo(letters, { yPercent: 108, opacity: 0, rotate: 6 }, { yPercent: 0, opacity: 1, rotate: 0, duration: 0.95, stagger: 0.05 }, 0.2)
				.fromTo(letters, { "--shine": "-60%" }, { "--shine": "160%", duration: 0.7, stagger: 0.06, ease: "power2.inOut" }, 0.95);
			// The light band returns now and then; slow enough to read as a reflection, not a loader.
			gsap.fromTo(letters, { "--shine": "-60%" }, { "--shine": "160%", duration: 0.8, stagger: 0.06, ease: "power2.inOut", repeat: -1, repeatDelay: 8, delay: 7 });
		}, el);
		return () => ctx.revert();
	}, [play]);

	useEffect(() => {
		const el = root.current;
		if (!el || reducedMotion()) return;
		const letters = Array.from(el.querySelectorAll<HTMLSpanElement>("[data-l]"));
		const word = el.querySelector<HTMLElement>("[data-word]")!;
		let raf = 0;
		let px = -9999;
		let py = -9999;
		const apply = () => {
			raf = 0;
			const r = el.getBoundingClientRect();
			const cx = r.left + r.width / 2;
			const cy = r.top + r.height / 2;
			const near = Math.abs(px - cx) < r.width / 2 + 200 && Math.abs(py - cy) < r.height / 2 + 160;
			gsap.to(word, { x: near ? (px - cx) * -0.012 : 0, y: near ? (py - cy) * -0.02 : 0, duration: 1.2, ease: "power3.out", overwrite: "auto" });
			for (const l of letters) {
				const lr = l.getBoundingClientRect();
				const dx = px - (lr.left + lr.width / 2);
				const dy = py - (lr.top + lr.height / 2);
				const d = Math.hypot(dx, dy) || 1;
				const pull = near ? Math.max(0, 1 - d / 240) : 0;
				l.style.setProperty("--lx", near ? `${px - lr.left}px` : "-999px");
				l.style.setProperty("--ly", near ? `${py - lr.top}px` : "-999px");
				gsap.to(l, { x: (dx / d) * pull * 3, y: (dy / d) * pull * 2, fontWeight: BASE_WEIGHT + pull * 260, duration: 0.7, ease: "power3.out", overwrite: "auto" });
			}
		};
		const move = (e: PointerEvent) => {
			if (e.pointerType !== "mouse") return;
			px = e.clientX;
			py = e.clientY;
			if (!raf) raf = requestAnimationFrame(apply);
		};
		addEventListener("pointermove", move, { passive: true });
		return () => {
			cancelAnimationFrame(raf);
			removeEventListener("pointermove", move);
		};
	}, []);

	return (
		<div ref={root} className={`relative flex select-none items-center ${className}`} style={{ fontSize: size }} role="img" aria-label="Shirasaya">
			<span data-mark className="mr-[0.42em] inline-block">
				<Logo size={Math.round(size * 1.05)} glow />
			</span>
			<span data-word className="wordmark-float relative -mr-[0.3em] inline-flex leading-none" style={{ letterSpacing: TRACK }} aria-hidden="true">
				{WORD.split("").map((c, i) => (
					<span key={i} className="inline-block overflow-hidden pb-[0.14em] pt-[0.04em]">
						<span data-l className="metal inline-block" style={{ fontWeight: BASE_WEIGHT }}>
							{c}
						</span>
					</span>
				))}
			</span>
		</div>
	);
}

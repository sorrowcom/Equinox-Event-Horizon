// Opening sequence (Prima Lux, "first light"). Darkness; a single point of light breaks where the
// mark's light sits on the home page, flaring into a thin horizontal streak; then the dark opens
// outward from that point like dawn spreading, uncovering the wallpaper while the home wordmark
// assembles itself underneath. One continuous movement: the home page is mounted and working the
// whole time, and any key or click fast-forwards it.
import { useLayoutEffect, useRef } from "react";
import gsap from "gsap";
import { MARK } from "../components/ui/Logo";

export function Intro({ short, onReveal, onDone }: { short: boolean; onReveal: () => void; onDone: () => void }) {
	const root = useRef<HTMLDivElement>(null);
	const flags = useRef({ revealed: false, done: false });
	const reveal = () => {
		if (flags.current.revealed) return;
		flags.current.revealed = true;
		onReveal();
	};
	const finish = () => {
		if (flags.current.done) return;
		flags.current.done = true;
		reveal();
		onDone();
	};

	useLayoutEffect(() => {
		const el = root.current!;
		const q = gsap.utils.selector(el);
		// Start the light where the home mark's own light point is, so the two meet.
		const mark = document.querySelector("[data-home-wordmark] [data-mark-svg]")?.getBoundingClientRect();
		const x = mark?.width ? mark.left + mark.width * (MARK.light.cx / 64) : innerWidth / 2;
		const y = mark?.width ? mark.top + mark.height * (MARK.light.cy / 64) : innerHeight * 0.4;
		const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
		el.style.setProperty("--x", `${x}px`);
		el.style.setProperty("--y", `${y}px`);
		const d = short ? 0.5 : 1;
		let tl: gsap.core.Timeline;
		const ctx = gsap.context(() => {
			tl = gsap.timeline({ onComplete: finish });
			tl.fromTo(q("[data-point]"), { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.9 * d, ease: "power2.out" }, 0.25 * d)
				.fromTo(q("[data-streak]"), { scaleX: 0, opacity: 0 }, { scaleX: 1, opacity: 1, duration: 1.1 * d, ease: "expo.out" }, 0.55 * d)
				.call(reveal, [], 1.05 * d)
				.fromTo(el, { "--r": "0px" }, { "--r": `${far}px`, duration: 1.9 * d, ease: "expo.inOut" }, 1.0 * d)
				.to(q("[data-point], [data-streak]"), { opacity: 0, duration: 0.9 * d, ease: "power2.in" }, 1.6 * d);
		}, el);
		const skip = (e: Event) => {
			if (e instanceof KeyboardEvent && ["Shift", "Control", "Alt", "Meta"].includes(e.key)) return;
			tl?.timeScale(6);
		};
		addEventListener("keydown", skip);
		el.addEventListener("pointerdown", skip);
		// Safety net: never leave the overlay up, whatever happens to the timeline.
		const guard = setTimeout(finish, 7000);
		return () => {
			clearTimeout(guard);
			removeEventListener("keydown", skip);
			ctx.revert();
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	return (
		<div ref={root} className="fixed inset-0 z-[200] cursor-pointer overflow-hidden" role="presentation" style={{ "--r": "0px" } as React.CSSProperties}>
			{/* The dark: a mask with a soft-edged hole that grows from the point of light. */}
			<div
				className="absolute inset-0 bg-black"
				style={{
					maskImage: "radial-gradient(circle at var(--x) var(--y), transparent var(--r), #000 calc(var(--r) * 1.5 + 1px))",
					WebkitMaskImage: "radial-gradient(circle at var(--x) var(--y), transparent var(--r), #000 calc(var(--r) * 1.5 + 1px))",
				}}
			/>
			<div data-streak className="pointer-events-none absolute h-px w-[70vw] -translate-x-1/2 opacity-0" style={{ left: "var(--x)", top: "var(--y)", background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.85) 50%, transparent)", boxShadow: "0 0 12px 1px rgba(255,255,255,0.35)" }} />
			<div data-point className="pointer-events-none absolute size-[7px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white opacity-0" style={{ left: "var(--x)", top: "var(--y)", boxShadow: "0 0 18px 6px rgba(255,255,255,0.75), 0 0 90px 30px rgba(255,255,255,0.18)" }} />
			<button onClick={finish} className="absolute bottom-6 right-6 rounded-[8px] px-2.5 py-1.5 text-[12px] text-mute transition-colors hover:text-corona">
				Skip intro
			</button>
		</div>
	);
}

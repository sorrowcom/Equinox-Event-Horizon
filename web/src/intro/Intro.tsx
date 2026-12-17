// Opening sequence ("the draw"). Darkness and a field of faint stars; a single point of light kindles
// where the mark's glint sits on the home page, charges, and flares into the glint of a drawn blade:
// a four-point star with a long anamorphic streak. One soft burst and a shockwave, a scatter of
// white petals thrown outward to drift down, and the dark opens from that point, uncovering whatever
// wallpaper is set (video, image or scene) while the home wordmark assembles underneath. The home page is mounted and working the whole
// time, and any key or click fast-forwards it. Skipped entirely with reduced motion or Lite mode;
// the burst is a single soft radial flash, never a strobe.
import { useLayoutEffect, useMemo, useRef } from "react";
import gsap from "gsap";
import { MARK, PETAL } from "../components/ui/Logo";

/** Petals thrown out at the draw: direction, reach, spin and size, made once per showing. */
function petalFlight(n: number) {
	return Array.from({ length: n }, (_, i) => {
		const a = (i / n) * Math.PI * 2 + Math.random() * 0.5;
		return { a, reach: 0.25 + Math.random() * 0.55, spin: (Math.random() - 0.5) * 720, size: 10 + Math.random() * 14, fall: 40 + Math.random() * 160, delay: Math.random() * 0.12 };
	});
}

/** One element, many box-shadows: a whole star field for the cost of a single paint. */
function starField(n: number) {
	const out: string[] = [];
	for (let i = 0; i < n; i++) {
		const x = Math.round(Math.random() * 100);
		const y = Math.round(Math.random() * 100);
		const a = (0.25 + Math.random() * 0.6).toFixed(2);
		const s = Math.random() < 0.12 ? 1 : 0;
		out.push(`${x}vw ${y}vh 0 ${s}px rgba(255,255,255,${a})`);
	}
	return out.join(",");
}

export function Intro({ short, onReveal, onDone }: { short: boolean; onReveal: () => void; onDone: () => void }) {
	const root = useRef<HTMLDivElement>(null);
	const flags = useRef({ revealed: false, done: false });
	const stars = useMemo(() => starField(140), []);
	const petals = useMemo(() => petalFlight(28), []);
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
		const ignite = 1.15 * d;
		let tl: gsap.core.Timeline;
		const ctx = gsap.context(() => {
			tl = gsap.timeline({ onComplete: finish });
			tl.fromTo(q("[data-stars]"), { opacity: 0, scale: 1.06 }, { opacity: 1, scale: 1, duration: 1.4 * d, ease: "power2.out" }, 0)
				// Kindle, then charge: the point swells and its halo breathes once.
				.fromTo(q("[data-point]"), { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.7 * d, ease: "power2.out" }, 0.2 * d)
				.fromTo(q("[data-halo]"), { scale: 0.2, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.8 * d, ease: "power2.out" }, 0.3 * d)
				.to(q("[data-halo]"), { scale: 1.5, duration: 0.35 * d, ease: "sine.inOut", yoyo: true, repeat: 1 }, 0.75 * d)
				// Flare: a four-point star and a long, faint anamorphic streak.
				.fromTo(q("[data-streak]"), { scaleX: 0, opacity: 0 }, { scaleX: 1, opacity: 1, duration: 0.9 * d, ease: "expo.out" }, 0.5 * d)
				.fromTo(q("[data-spike]"), { scaleY: 0, opacity: 0 }, { scaleY: 1, opacity: 1, duration: 0.7 * d, ease: "expo.out" }, 0.62 * d)
				.fromTo(q("[data-ana]"), { scaleX: 0.2, opacity: 0 }, { scaleX: 1, opacity: 1, duration: 1.2 * d, ease: "expo.out" }, 0.6 * d)
				.to(q("[data-point]"), { scale: 2.4, duration: 0.18 * d, ease: "power3.in" }, ignite - 0.18 * d)
				// The draw: one soft radial burst and a shockwave, and the dark opens. Petals are thrown out below.
				.fromTo(q("[data-burst]"), { opacity: 0 }, { opacity: 1, duration: 0.07 * d, ease: "none" }, ignite)
				.to(q("[data-burst]"), { opacity: 0, duration: 0.9 * d, ease: "power2.out" }, ignite + 0.07 * d)
				// Sized, not scaled, so their lines stay hairline-thin as they grow (two elements: cheap layout).
				.fromTo(q("[data-wave]"), { width: 0, height: 0, opacity: 1 }, { width: far * 2.2, height: far * 2.2, opacity: 0, duration: 1.3 * d, ease: "expo.out" }, ignite)
				.call(reveal, [], ignite)
				// Petals: thrown out fast, then slowing and drifting down as they fade.
				.add(
					q("[data-petal]").map((p, i) => {
						const f = petals[i];
						const r = far * f.reach;
						return gsap.fromTo(p, { x: 0, y: 0, scale: 0.2, rotation: 0, opacity: 1 }, { x: Math.cos(f.a) * r, y: Math.sin(f.a) * r + f.fall, scale: 1, rotation: f.spin, opacity: 0, duration: 2.1 * d, ease: "power3.out", delay: f.delay * d });
					}),
					ignite,
				)
				.fromTo(el, { "--r": "0px" }, { "--r": `${far}px`, duration: 1.7 * d, ease: "expo.inOut" }, ignite - 0.1 * d)
				.to(q("[data-point], [data-halo], [data-streak], [data-spike], [data-ana], [data-stars]"), { opacity: 0, duration: 0.8 * d, ease: "power2.in" }, ignite + 0.45 * d);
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

	const at = { left: "var(--x)", top: "var(--y)" };
	return (
		<div ref={root} className="fixed inset-0 z-[200] cursor-pointer overflow-hidden" role="presentation" style={{ "--r": "0px" } as React.CSSProperties}>
			{/* The dark: a mask with a soft-edged hole that grows from the point of light. */}
			<div
				className="absolute inset-0 bg-black"
				style={{
					maskImage: "radial-gradient(circle at var(--x) var(--y), transparent var(--r), #000 calc(var(--r) * 1.5 + 1px))",
					WebkitMaskImage: "radial-gradient(circle at var(--x) var(--y), transparent var(--r), #000 calc(var(--r) * 1.5 + 1px))",
				}}
			>
				<div data-stars className="absolute left-0 top-0 size-px opacity-0" style={{ boxShadow: stars }} />
			</div>
			<div data-ana className="pointer-events-none absolute h-[3px] w-[150vw] -translate-x-1/2 -translate-y-1/2 opacity-0" style={{ ...at, background: "linear-gradient(90deg, transparent, rgba(170,190,255,0.18) 30%, rgba(220,230,255,0.45) 50%, rgba(170,190,255,0.18) 70%, transparent)", filter: "blur(1.5px)" }} />
			<div data-streak className="pointer-events-none absolute h-px w-[70vw] -translate-x-1/2 opacity-0" style={{ ...at, background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.9) 50%, transparent)", boxShadow: "0 0 12px 1px rgba(255,255,255,0.35)" }} />
			<div data-spike className="pointer-events-none absolute h-[22vh] w-px -translate-x-1/2 -translate-y-1/2 opacity-0" style={{ ...at, background: "linear-gradient(180deg, transparent, rgba(255,255,255,0.85) 50%, transparent)" }} />
			<div data-halo className="pointer-events-none absolute size-[120px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-0" style={{ ...at, background: "radial-gradient(circle, rgba(255,255,255,0.35), rgba(255,255,255,0.08) 40%, transparent 70%)" }} />
			<div data-wave className="pointer-events-none absolute size-0 -translate-x-1/2 -translate-y-1/2 rounded-full opacity-0" style={{ ...at, boxShadow: "0 0 0 1.5px rgba(255,255,255,0.7), 0 0 24px 2px rgba(255,255,255,0.35), inset 0 0 18px rgba(255,255,255,0.25)" }} />
			{petals.map((f, i) => (
				<svg key={i} data-petal viewBox="-10 -10 20 20" width={f.size} height={f.size} className="pointer-events-none absolute -ml-[0.5em] -mt-[0.5em] opacity-0" style={{ ...at, fontSize: f.size }} aria-hidden="true">
					<path d={PETAL} fill="#f4f4f6" />
				</svg>
			))}
			<div data-point className="pointer-events-none absolute size-[7px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white opacity-0" style={{ ...at, boxShadow: "0 0 18px 6px rgba(255,255,255,0.75), 0 0 90px 30px rgba(255,255,255,0.18)" }} />
			<div data-burst className="pointer-events-none absolute inset-0 opacity-0" style={{ background: "radial-gradient(circle at var(--x) var(--y), rgba(255,255,255,0.95), rgba(255,255,255,0.55) 12%, rgba(220,228,255,0.18) 38%, transparent 70%)" }} />
			<button onClick={finish} className="absolute bottom-6 right-6 rounded-[calc(8px*var(--corner,1))] px-2.5 py-1.5 text-[length:calc(12px*var(--text,1))] text-mute transition-colors hover:text-corona">
				Skip intro
			</button>
		</div>
	);
}

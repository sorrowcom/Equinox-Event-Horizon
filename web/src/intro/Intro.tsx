// Opening sequence. With a black hole scene: darkness gives way to stars, the camera falls toward
// the hole as its disk forms, the mark draws out of the photon ring, the letters rise and
// "Event Horizon" settles beneath them. Other scenes: a point of light, converging sparks, the ring,
// the wordmark, then the ring grows into the planet's horizon. Either way the home page arrives underneath. The app is mounted and working the whole time; this never delays readiness.
// Any key or click fast-forwards it (the motion stays continuous rather than cutting away).
import { useLayoutEffect, useRef } from "react";
import gsap from "gsap";
import { MARK } from "../components/ui/Logo";
import { introClock } from "../scenes/introClock";

const SPARKS = 44;

export function Intro({ short, hole, onReveal, onDone }: { short: boolean; hole: boolean; onReveal: () => void; onDone: () => void }) {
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
		introClock.p = 1;
		reveal();
		onDone();
	};

	useLayoutEffect(() => {
		const el = root.current!;
		const q = gsap.utils.selector(el);
		let tl: gsap.core.Timeline;
		const ctx = gsap.context(() => {
			const ring = q("[data-ring]");
			const blade = q("[data-blade]");
			const letters = q("[data-l]");
			const sparks = q("[data-spark]");
			const halo = q("[data-halo]");
			const mark = q("[data-mark]");
			// Where the planet's rim sits in the Horizon scene: the ring grows to meet it.
			const W = innerWidth;
			const H = innerHeight;
			const markBox = (mark[0] as Element).getBoundingClientRect();
			const R = Math.max(W * 0.95, 900);
			const scale = R / (markBox.width * (MARK.ring.r / 64));
			const dy = H * 0.72 + R - (markBox.top + markBox.height / 2);
			const dx = W / 2 - (markBox.left + markBox.width / 2);
			const ringLen = 2 * Math.PI * MARK.ring.r;

			tl = gsap.timeline({ defaults: { ease: "expo.out" }, onComplete: finish });
			gsap.set(ring, { strokeDasharray: ringLen, strokeDashoffset: ringLen });
			gsap.set(blade, { opacity: 0, scale: 0.6, transformOrigin: "32px 32px" });
			gsap.set(letters, { yPercent: 110, opacity: 0, "--shine": "-60%" });
			if (hole) {
				const d = short ? 0.45 : 1;
				// Line the intro's mark up with the home wordmark it hands over to.
				const home = document.querySelector("[data-home-wordmark]")?.getBoundingClientRect();
				if (home?.height) gsap.set(q("[data-stage]"), { top: home.top + home.height / 2 });
				const sub = q("[data-sub]");
				introClock.p = 0;
				gsap.set(halo, { opacity: 0 });
				tl.to(q("[data-veil]"), { opacity: 0, duration: 1.4 * d, ease: "power2.out" }, 0.15 * d)
					.to(introClock, { p: 1, duration: 3.6 * d, ease: "power2.inOut" }, 0.1 * d)
					.to(ring, { strokeDashoffset: 0, duration: 1.2 * d, ease: "expo.inOut" }, 1.9 * d)
					.to(blade, { opacity: 1, scale: 1, duration: 0.7, ease: "back.out(1.6)" }, ">-0.45")
					.to(letters, { yPercent: 0, opacity: 1, duration: 0.8, stagger: 0.07 }, "<0.05")
					.to(letters, { "--shine": "160%", duration: 0.8, stagger: 0.06, ease: "power2.inOut" }, "<0.5")
					.fromTo(sub, { opacity: 0, letterSpacing: "1.1em", filter: "blur(4px)" }, { opacity: 1, letterSpacing: "0.5em", filter: "blur(0px)", duration: 1.1, ease: "power3.out" }, "<0.25")
					.addLabel("reveal", `+=${short ? 0.2 : 0.55}`)
					.call(reveal, [], "reveal")
					// The intro's mark and letters hand over to the home page's own, which enter in the same place.
					.to([q("[data-word]"), sub, mark], { opacity: 0, y: -10, filter: "blur(6px)", duration: 0.55, stagger: 0.04, ease: "power2.in" }, "reveal");
				return;
			}
			if (!short) {
				const pt = q("[data-point]");
				tl.fromTo(pt, { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.6, ease: "power2.out" })
					// Sparks start scattered and fall inward, feeding the point.
					.fromTo(
						sparks,
						{ x: () => gsap.utils.random(-260, 260), y: () => gsap.utils.random(-200, 200), opacity: 0, scale: () => gsap.utils.random(0.6, 1.6) },
						{ x: 0, y: 0, opacity: 1, scale: 0.3, duration: 1.1, stagger: { each: 0.012, from: "random" }, ease: "power3.in" },
						0.1,
					)
					.to(sparks, { opacity: 0, duration: 0.2 }, ">-0.15")
					.to(pt, { scale: 1.6, duration: 0.25, ease: "power2.in" }, "<")
					.to(pt, { scale: 0, opacity: 0, duration: 0.5, ease: "expo.out" }, ">")
					.fromTo(halo, { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: 1.2 }, "<");
			}
			tl.to(ring, { strokeDashoffset: 0, duration: short ? 0.7 : 1.1, ease: "expo.inOut" }, short ? 0 : "<0.05")
				.to(blade, { opacity: 1, scale: 1, duration: short ? 0.5 : 0.8, ease: "back.out(1.6)" }, short ? 0.35 : "<0.55")
				.to(letters, { yPercent: 0, opacity: 1, duration: 0.8, stagger: 0.045 }, short ? 0.45 : "<0.15")
				.to(letters, { "--shine": "160%", duration: 0.8, stagger: 0.06, ease: "power2.inOut" }, short ? 0.8 : "<0.45")
				.addLabel("reveal", short ? 1.25 : "+=0.15")
				.call(reveal, [], "reveal")
				// The ring swells into the horizon; the letters lift away; the dark lifts off the scene.
				.to(q("[data-word]"), { y: -24, opacity: 0, filter: "blur(6px)", duration: 0.6, ease: "power2.in" }, "reveal")
				.to(blade, { opacity: 0, duration: 0.3 }, "reveal")
				.to(halo, { opacity: 0, duration: 0.5 }, "reveal")
				.to(mark, { x: dx, y: dy, scale, duration: 1.3, ease: "expo.inOut" }, "reveal")
				.to(ring, { strokeWidth: 0.25, duration: 1.3, ease: "expo.inOut" }, "reveal")
				.to(q("[data-veil]"), { opacity: 0, duration: 1.1, ease: "power2.inOut" }, "reveal+=0.25")
				.to(mark, { opacity: 0, duration: 0.5 }, "reveal+=0.95");
		}, el);
		const skip = (e: Event) => {
			if (e instanceof KeyboardEvent && ["Shift", "Control", "Alt", "Meta"].includes(e.key)) return;
			tl?.timeScale(6);
		};
		addEventListener("keydown", skip);
		el.addEventListener("pointerdown", skip);
		// Safety net: never leave the overlay up, whatever happens to the timeline.
		const guard = setTimeout(finish, 9000);
		return () => {
			clearTimeout(guard);
			removeEventListener("keydown", skip);
			ctx.revert();
			// Reverting puts the camera back at the start of the approach; the scene must stay where it ended.
			introClock.p = 1;
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	return (
		<div ref={root} className="fixed inset-0 z-[200] cursor-pointer overflow-hidden" role="presentation">
			<div data-veil className="absolute inset-0 bg-void" />
			{/* With a black hole the mark sits where the hole is focused (36% down), like the home wordmark. */}
			<div data-stage className={`absolute inset-x-0 grid place-items-center ${hole ? "top-[36%] -translate-y-1/2" : "inset-y-0"}`}>
				<div className="relative flex items-center gap-[0.32em] text-[clamp(44px,11.5vw,76px)]">
					<div data-halo className="pointer-events-none absolute left-[0.5em] top-1/2 size-[3.2em] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-0" style={{ background: "radial-gradient(closest-side, color-mix(in oklab, var(--accent-b) 22%, transparent), transparent)" }} />
					<svg data-mark viewBox="0 0 64 64" className="relative size-[1.12em] overflow-visible" aria-hidden="true">
						<defs>
							<linearGradient id="intro-metal" x1="10" y1="10" x2="54" y2="54" gradientUnits="userSpaceOnUse">
								<stop offset="0" stopColor="#ffffff" />
								<stop offset="0.5" stopColor="var(--accent-a)" />
								<stop offset="1" stopColor="#ffffff" />
							</linearGradient>
							<linearGradient id="intro-disk" x1="3" y1="38" x2="61" y2="28" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#e59a5c" stopOpacity="0.35" /><stop offset="0.3" stopColor="#ffd9ad" /><stop offset="0.5" stopColor="#fff8ef" /><stop offset="0.7" stopColor="#ffd9ad" /><stop offset="1" stopColor="#e59a5c" stopOpacity="0.35" /></linearGradient>
							<radialGradient id="intro-point">
								<stop offset="0" stopColor="#fff" />
								<stop offset="0.3" stopColor="var(--accent-b)" stopOpacity="0.85" />
								<stop offset="1" stopColor="var(--accent-b)" stopOpacity="0" />
							</radialGradient>
						</defs>
						<circle data-ring cx={MARK.ring.cx} cy={MARK.ring.cy} r={MARK.ring.r} fill="none" stroke="url(#intro-metal)" strokeWidth="5" transform="rotate(-90 32 32)" style={{ filter: "drop-shadow(0 0 6px rgba(255,236,210,0.45))" }} />
						<g data-blade>
							<path d={MARK.cut} fill="none" stroke="var(--color-void)" strokeWidth="5" strokeLinecap="round" />
							<path d={MARK.blade} fill="url(#intro-disk)" />
						</g>
						<circle data-point cx="32" cy="32" r="14" fill="url(#intro-point)" opacity="0" style={{ transformOrigin: "32px 32px" }} />
						{Array.from({ length: SPARKS }, (_, i) => (
							<circle key={i} data-spark cx="32" cy="32" r={i % 3 ? 0.7 : 1.1} fill={i % 2 ? "var(--accent-a)" : "#fff"} opacity="0" />
						))}
					</svg>
					<div data-word className="flex overflow-hidden pb-[0.08em] font-[640] leading-none tracking-[-0.045em]" aria-label="Equinox">
						{"Equinox".split("").map((c, i) => (
							<span key={i} data-l className="metal inline-block" aria-hidden="true">
								{c}
							</span>
						))}
					</div>
					{hole && (
						<p data-sub className="absolute left-1/2 top-full mt-[0.5em] -translate-x-1/2 whitespace-nowrap pl-[0.5em] text-[clamp(11px,2.8vw,14px)] font-medium uppercase text-corona opacity-0 [text-shadow:0_0_12px_rgba(0,0,0,0.9)]">
							Event Horizon
						</p>
					)}
				</div>
			</div>
			<button onClick={finish} className="absolute bottom-6 right-6 rounded-[8px] px-2.5 py-1.5 text-[12px] text-mute transition-colors hover:text-corona">
				Skip intro
			</button>
		</div>
	);
}

// The Shirasaya mark: a silver tsuba (the round guard of a sword), dim where it turns away and bright
// toward the upper right, where the blade's glint flares over the rim; a single white sakura petal
// rests inside it.
// Geometry is exported so the intro can start its light from the same point.
import { useId } from "react";

/** A sakura petal, notch up, centred on 0,0, about 17 units tall. */
export const PETAL = "M0 8.6 C-8.4 4.6 -8.2 -4.8 -3.6 -8.4 L0 -4.6 L3.6 -8.4 C8.2 -4.8 8.4 4.6 0 8.6 Z";

export const MARK = {
	ring: { cx: 32, cy: 32, r: 18 },
	/** The point of first light, on the ring at 40 degrees above the horizontal. */
	light: { cx: 45.8, cy: 20.4 },
};

export function Logo({ size = 24, className = "", glow = false }: { size?: number; className?: string; glow?: boolean }) {
	const id = useId().replace(/:/g, "");
	// Small sizes need a heavier ring or the mark turns into a grey dot, and drop the fine detail.
	const small = size < 22;
	const ringW = small ? 6.5 : 5;
	return (
		<svg width={size} height={size} viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true" data-mark-svg>
			<defs>
				<linearGradient id={`m${id}`} x1="14" y1="50" x2="50" y2="14" gradientUnits="userSpaceOnUse">
					<stop offset="0" stopColor="#4a4c53" />
					<stop offset="0.55" stopColor="#b9bcc5" />
					<stop offset="1" stopColor="#ffffff" />
				</linearGradient>
				<linearGradient id={`p${id}`} x1="0" y1="-9" x2="0" y2="9" gradientUnits="userSpaceOnUse">
					<stop offset="0" stopColor="#ffffff" />
					<stop offset="1" stopColor="#d9dade" />
				</linearGradient>
				<radialGradient id={`l${id}`}>
					<stop offset="0" stopColor="#ffffff" />
					<stop offset="0.35" stopColor="#ffffff" stopOpacity="0.55" />
					<stop offset="1" stopColor="#ffffff" stopOpacity="0" />
				</radialGradient>
				<radialGradient id={`k${id}`}>
					<stop offset="0" stopColor="#ffffff" />
					<stop offset="1" stopColor="#ffffff" stopOpacity="0" />
				</radialGradient>
			</defs>
			{/* The shadow inside the guard, so the mark still reads on light themes. */}
			<circle cx={32} cy={32} r={MARK.ring.r - ringW / 2} fill="#000" />
			<circle {...MARK.ring} stroke={`url(#m${id})`} strokeWidth={ringW} />
			{!small && <path d="M18.6 26.2 A14.6 14.6 0 0 1 26.2 18.6" stroke="#fff" strokeOpacity="0.5" strokeWidth="1.1" strokeLinecap="round" />}
			<path data-petal transform="translate(30.5 33.5) rotate(36)" d={PETAL} fill={`url(#p${id})`} />
			<circle {...MARK.light} r={glow ? 13 : 9} fill={`url(#l${id})`} />
			{!small && <ellipse {...MARK.light} rx={glow ? 13 : 10} ry={0.9} fill={`url(#k${id})`} />}
			{!small && <ellipse {...MARK.light} rx={0.9} ry={glow ? 13 : 10} fill={`url(#k${id})`} />}
			<circle {...MARK.light} r={ringW * 0.62} fill="#fff" />
		</svg>
	);
}

// The Equinox mark (3.1, Prima Lux II): a silver horizon ring, dim where it turns away and bright
// toward the upper right, where a point of light flares over the rim; an orbit of light crosses
// behind the horizon and back in front of it.
// Geometry is exported so the intro can start its light from the same point.
import { useId } from "react";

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
	const orbit = (front: boolean) => (
		<g transform="rotate(-16 32 32)">
			<ellipse cx={32} cy={32} rx={27} ry={6.8} stroke={`url(#o${id})`} strokeWidth={front ? 1.8 : 1.3} opacity={front ? 1 : 0.45} clipPath={front ? `url(#f${id})` : undefined} />
		</g>
	);
	return (
		<svg width={size} height={size} viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true" data-mark-svg>
			<defs>
				<linearGradient id={`m${id}`} x1="14" y1="50" x2="50" y2="14" gradientUnits="userSpaceOnUse">
					<stop offset="0" stopColor="#4a4c53" />
					<stop offset="0.55" stopColor="#b9bcc5" />
					<stop offset="1" stopColor="#ffffff" />
				</linearGradient>
				<linearGradient id={`o${id}`} x1="5" y1="0" x2="59" y2="0" gradientUnits="userSpaceOnUse">
					<stop offset="0" stopColor="#fff" stopOpacity="0" />
					<stop offset="0.5" stopColor="#fff" stopOpacity="0.95" />
					<stop offset="1" stopColor="#fff" stopOpacity="0" />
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
				<clipPath id={`f${id}`}>
					<rect x="0" y="32" width="64" height="40" />
				</clipPath>
			</defs>
			{/* The orbit of light passes behind the horizon and back in front of it. */}
			{!small && orbit(false)}
			{/* The shadow inside the ring, so the mark still reads as a horizon on light themes. */}
			<circle cx={32} cy={32} r={MARK.ring.r - ringW / 2} fill="#000" />
			<circle {...MARK.ring} stroke={`url(#m${id})`} strokeWidth={ringW} />
			{!small && <path d="M18.6 26.2 A14.6 14.6 0 0 1 26.2 18.6" stroke="#fff" strokeOpacity="0.55" strokeWidth="1.1" strokeLinecap="round" />}
			{!small && orbit(true)}
			<circle {...MARK.light} r={glow ? 13 : 9} fill={`url(#l${id})`} />
			{!small && <ellipse {...MARK.light} rx={glow ? 13 : 10} ry={0.9} fill={`url(#k${id})`} />}
			{!small && <ellipse {...MARK.light} rx={0.9} ry={glow ? 13 : 10} fill={`url(#k${id})`} />}
			<circle {...MARK.light} r={ringW * 0.62} fill="#fff" />
		</svg>
	);
}

// The Equinox mark (3.0, Prima Lux, "first light"): a silver horizon ring, dim where it turns away
// and bright toward the upper right, where a single point of light breaks over the rim.
// Geometry is exported so the intro can start its light from the same point.
import { useId } from "react";

export const MARK = {
	ring: { cx: 32, cy: 32, r: 18 },
	/** The point of first light, on the ring at 40 degrees above the horizontal. */
	light: { cx: 45.8, cy: 20.4 },
};

export function Logo({ size = 24, className = "", glow = false }: { size?: number; className?: string; glow?: boolean }) {
	const id = useId().replace(/:/g, "");
	// Small sizes need a heavier ring or the mark turns into a grey dot.
	const ringW = size < 22 ? 6.5 : 5;
	return (
		<svg width={size} height={size} viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true" data-mark-svg>
			<defs>
				<linearGradient id={`m${id}`} x1="14" y1="50" x2="50" y2="14" gradientUnits="userSpaceOnUse">
					<stop offset="0" stopColor="#4a4c53" />
					<stop offset="0.55" stopColor="#b9bcc5" />
					<stop offset="1" stopColor="#ffffff" />
				</linearGradient>
				<radialGradient id={`l${id}`}>
					<stop offset="0" stopColor="#ffffff" />
					<stop offset="0.35" stopColor="#ffffff" stopOpacity="0.55" />
					<stop offset="1" stopColor="#ffffff" stopOpacity="0" />
				</radialGradient>
			</defs>
			{/* The shadow inside the ring, so the mark still reads as a horizon on light themes. */}
			<circle cx={32} cy={32} r={MARK.ring.r - ringW / 2} fill="#000" />
			<circle {...MARK.ring} stroke={`url(#m${id})`} strokeWidth={ringW} />
			<circle {...MARK.light} r={glow ? 13 : 9} fill={`url(#l${id})`} />
			<circle {...MARK.light} r={ringW * 0.62} fill="#fff" />
		</svg>
	);
}

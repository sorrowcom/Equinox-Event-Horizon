// The Equinox mark (3.0, Event Horizon): a black hole seen just above its disk. A platinum photon
// ring, brightest top and bottom where lensing gathers light, and the warm near side of the
// accretion disk crossing in front of it. Geometry is exported so the intro draws the same paths.
import { useId } from "react";

export const MARK = {
	ring: { cx: 32, cy: 32, r: 17.5 },
	/** The disk's near side: a crescent between two ellipses tilted -9 degrees. */
	blade: "M3.6 38.4 A28.8 8.6 -9 0 0 60.4 29.4 A28.8 3.2 -9 0 1 3.6 38.4 Z",
	/** The dark gap above the disk where it passes in front of the ring; it's what reads at small sizes. */
	cut: "M2.6 39.3 A30 8.4 -9 0 0 61.4 30",
};

export function Logo({ size = 24, className = "", glow = false }: { size?: number; className?: string; glow?: boolean }) {
	const id = useId().replace(/:/g, "");
	// Small sizes need a heavier ring and cut or the mark turns into a grey dot.
	const small = size < 22;
	const ringW = small ? 6 : 5;
	return (
		<svg width={size} height={size} viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
			<defs>
				<linearGradient id={`m${id}`} x1="32" y1="13" x2="32" y2="51" gradientUnits="userSpaceOnUse">
					<stop offset="0" stopColor="#ffffff" />
					<stop offset="0.5" stopColor="color-mix(in oklab, var(--color-silver) 55%, var(--color-void))" />
					<stop offset="1" stopColor="color-mix(in oklab, var(--color-corona) 92%, var(--accent-b))" />
				</linearGradient>
				<linearGradient id={`d${id}`} x1="3" y1="38" x2="61" y2="28" gradientUnits="userSpaceOnUse">
					<stop offset="0" stopColor="#e59a5c" stopOpacity="0.35" />
					<stop offset="0.3" stopColor="#ffd9ad" />
					<stop offset="0.5" stopColor="#fff8ef" />
					<stop offset="0.7" stopColor="#ffd9ad" />
					<stop offset="1" stopColor="#e59a5c" stopOpacity="0.35" />
				</linearGradient>
				{glow && (
					<filter id={`g${id}`} x="-50%" y="-50%" width="200%" height="200%">
						<feGaussianBlur stdDeviation="3" />
					</filter>
				)}
			</defs>
			{glow && <circle {...MARK.ring} stroke="#ffd9ad" strokeOpacity="0.3" strokeWidth={ringW + 4} filter={`url(#g${id})`} />}
			{/* The shadow, so the mark still reads as a hole on light themes. */}
			<circle cx={32} cy={32} r={MARK.ring.r - ringW / 2} fill="var(--color-void)" />
			<circle {...MARK.ring} stroke={`url(#m${id})`} strokeWidth={ringW} />
			<path d={MARK.cut} stroke="var(--color-void)" strokeWidth={small ? 6 : 5} strokeLinecap="round" />
			<path d={MARK.blade} fill={`url(#d${id})`} />
		</svg>
	);
}

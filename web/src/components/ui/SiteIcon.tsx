// Brand icons for shortcuts. simple-icons paths are drawn in the brand colour unless it is too dark
// to read on Shirasaya's near-black, in which case they are drawn in corona white.
import { Globe } from "lucide-react";
import { useState } from "react";
import icons from "../../data/brand-icons.json";

type Icon = { title: string; hex: string; path: string };
const ICONS = icons as Record<string, Icon>;

function luminance(hex: string) {
	const n = parseInt(hex, 16);
	const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
		const s = v / 255;
		return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

export function SiteIcon({ icon, favicon, size = 20, mono = false, className = "" }: { icon?: string; favicon?: string; size?: number; mono?: boolean; className?: string }) {
	const [broken, setBroken] = useState(false);
	const si = icon && ICONS[icon];
	if (si) {
		const fill = mono || luminance(si.hex) < 0.04 ? "var(--color-corona)" : `#${si.hex}`;
		return (
			<svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true">
				<path d={si.path} fill={fill} />
			</svg>
		);
	}
	const src = (icon && /^(\/|data:image\/)/.test(icon) ? icon : favicon) || "";
	if (src && !broken) {
		return <img src={src} width={size} height={size} alt="" className={`object-contain ${className}`} onError={() => setBroken(true)} draggable={false} loading="lazy" />;
	}
	return <Globe size={size * 0.9} strokeWidth={1.5} className={`text-silver ${className}`} aria-hidden="true" />;
}

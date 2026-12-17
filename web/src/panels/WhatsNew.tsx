// What's new: the release notes for this version, revealed one group at a time.
import { motion } from "motion/react";
import { Sparkles, Orbit, Rows3, Server, Wifi, Sunrise, Globe, Feather, Palette, LayoutDashboard, Accessibility } from "lucide-react";
import { Sheet } from "../components/ui/primitives";
import { ease } from "../lib/motion";

const NOTES: { icon: typeof Sparkles; title: string; items: string[] }[] = [
	{ icon: Feather, title: "Equinox is now Shirasaya", items: ["A new name, after the plain white scabbard that holds a blade at rest. Your settings, tabs, history and bookmarks carried over.", "A new mark and a new opening: the blade's glint and a burst of petals, then your wallpaper, image or video."] },
	{ icon: Palette, title: "Workshop", items: ["Wallpapers and themes in one place: browse, search, preview and favourite. Add your own images and videos, then crop, trim, blur, dim and change their speed.", "Edit colours, font, corners, glass, cursor and interface sounds with a live preview. Make a theme from any wallpaper, and share themes as a file or a code. Fifteen starter themes."] },
	{ icon: LayoutDashboard, title: "Widgets and tools", items: ["Widgets on the home page: clock, weather, notes, to-do, timer, calendar and music. Drag to reorder; open them with the Widgets button.", "A Tools panel with a calculator, unit converter and translator. Bookmark folders, and page screenshots in desktop Chrome and Edge."] },
	{ icon: Accessibility, title: "Comfort", items: ["First-run setup, profiles, text size, high contrast and data saver.", "Undo after deleting almost anything, and exports that include your themes and widgets."] },
	{ icon: Globe, title: "Use Shirasaya anywhere", items: ["Shirasaya Launcher can give your PC a public HTTPS address through a Cloudflare Tunnel, so your phone and other computers can use it from any network.", "Only devices you pair with the launcher's pairing link can use it, unless you choose to let anyone with the link in. Everyone's Shirasaya browsing goes through your PC and internet connection."] },
	{ icon: Feather, title: "Lite mode and liquid glass", items: ["Lite mode for devices that can barely run anything: no blur, no video or 3D, minimal motion. It turns on by itself on weak devices.", "Clear liquid glass panels, menus and bars. Switch to solid in Settings, Appearance."] },
	{ icon: Sunrise, title: "Prima Lux", items: ["Live video wallpapers that loop without a seam and pause while you browse. Add your own video or image in the Workshop.", "A new home: the SHIRASAYA wordmark, a search bar that leaves the singularity in view, and the Orbital Dock, which magnifies sites under the cursor and groups them into constellations.", "A new mark, first light breaking over a horizon, and an opening that spreads the light outward from it.", "No more access code: Shirasaya opens directly."] },
	{ icon: Orbit, title: "Rendered black hole", items: ["A ray-traced black hole on the home page: each pixel's light is bent by the hole's gravity, so the shadow, photon ring and lensed disk come from the physics.", "Four looks (Event Horizon, Singularity, Void, Accretion) and Singularity Studio to change the disk, camera, lensing, glow, dust and stars, with import and export.", "Still available as a wallpaper in the Workshop."] },
	{ icon: Sparkles, title: "Shirasaya AI", items: ["A sidebar (Alt+I) for chat, writing, code, translation and explanations, streamed from the models the server offers: Claude or a local model server.", "Summarize this page reads the current tab only when you click it. Chats stay in this browser.", "Off until the server's operator adds a provider; keys never reach the browser."] },
	{ icon: Wifi, title: "Your devices, through your PC", items: ["Shirasaya Launcher can serve Shirasaya to your phone and other computers, with all their Shirasaya browsing going through your PC.", "There is no password: anyone who can reach the address can use it, so keep it on your own network or Tailscale. Phones need an HTTPS address; the launcher explains how."] },
	{ icon: Server, title: "Connection Center", items: ["Several relays at once: Shirasaya measures each one, avoids failing ones and moves open tabs to a healthy relay without reloading them."] },
	{ icon: Rows3, title: "Downloads and search", items: ["A download manager: files save with their real names, with progress, cancel and retry.", "Bing is the default search. When an engine answers with a bot check, Shirasaya offers the same search elsewhere."] },
];

export default function WhatsNew({ open, onClose }: { open: boolean; onClose: () => void }) {
	return (
		<Sheet open={open} onClose={onClose} title={`What's new in Shirasaya ${__APP_VERSION__}`} icon={Sparkles} width={640}>
			<div className="relative p-6">
				{/* The timeline draws down as the groups arrive. */}
				<motion.span aria-hidden="true" initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ duration: 1.4, ease: ease.out, delay: 0.1 }} className="absolute bottom-8 left-[39px] top-8 w-px origin-top bg-gradient-to-b from-silver/50 via-line to-transparent" />
				<ol className="relative flex flex-col gap-6">
					{NOTES.map((n, i) => (
						<motion.li key={n.title} initial={{ opacity: 0, x: -10, filter: "blur(4px)" }} animate={{ opacity: 1, x: 0, filter: "blur(0px)" }} transition={{ duration: 0.55, ease: ease.out, delay: 0.15 + i * 0.08 }} className="flex gap-4">
							<span className="relative z-[1] grid size-8 shrink-0 place-items-center rounded-full bg-umbra-2 text-silver shadow-[0_0_0_4px_var(--color-umbra),inset_0_0_0_1px_var(--color-line)]">
								<n.icon size={14} strokeWidth={1.75} />
							</span>
							<div className="pt-1">
								<h3 className="text-[length:calc(14px*var(--text,1))] font-medium text-corona">{n.title}</h3>
								<ul className="mt-1.5 flex flex-col gap-1 text-[length:calc(12.5px*var(--text,1))] leading-relaxed text-silver">
									{n.items.map((it) => (
										<li key={it}>{it}</li>
									))}
								</ul>
							</div>
						</motion.li>
					))}
				</ol>
			</div>
		</Sheet>
	);
}

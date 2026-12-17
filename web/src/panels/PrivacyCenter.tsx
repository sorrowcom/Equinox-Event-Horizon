// Privacy and Security Center: what Shirasaya keeps, who can see what, and the controls for each.
// Copy here must stay accurate: Shirasaya is a proxy browser, not an anonymity tool.
import { motion } from "motion/react";
import { withUndo } from "../lib/undo";
import { useEffect, useState, type ReactNode } from "react";
import { Shield, Trash2, Eye, Server, HardDrive, Lock, Cookie, Ban } from "lucide-react";
import { useStore } from "../state/store";
import { Sheet, Switch } from "../components/ui/primitives";
import { clearProxyData } from "../proxy/engine";
import { toast } from "../components/ui/toast";
import { rise, stagger } from "../lib/motion";

function Card({ icon: I, title, children }: { icon: typeof Shield; title: string; children: ReactNode }) {
	return (
		<motion.section variants={rise} className="rounded-[var(--radius-md)] bg-umbra-2/60 p-4 hairline">
			<h3 className="flex items-center gap-2 text-[length:calc(13.5px*var(--text,1))] font-medium text-corona">
				<I size={15} strokeWidth={1.75} className="text-silver" /> {title}
			</h3>
			<div className="mt-2 text-[length:calc(12.5px*var(--text,1))] leading-relaxed text-silver">{children}</div>
		</motion.section>
	);
}

export default function PrivacyCenter({ open, onClose }: { open: boolean; onClose: () => void }) {
	const st = useStore((s) => s.settings);
	const set = useStore((s) => s.setSettings);
	const history = useStore((s) => s.history.length);
	const searches = useStore((s) => s.searchHistory.length);
	const bookmarks = useStore((s) => s.bookmarks.length);
	const isolated = useStore((s) => s.workspaces.filter((w) => w.isolated).length);
	const [ports, setPorts] = useState<number[] | null>(null);
	useEffect(() => {
		if (!open) return;
		fetch("/api/status")
			.then((r) => r.json())
			.then((d) => setPorts(Array.isArray(d.allowedPorts) ? d.allowedPorts : null))
			.catch(() => setPorts(null));
	}, [open]);
	const btn = "inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 text-[length:calc(12.5px*var(--text,1))] text-silver hairline transition-colors hover:bg-umbra hover:text-corona";
	return (
		<Sheet open={open} onClose={onClose} title="Privacy and security" icon={Shield} width={760}>
			<motion.div variants={stagger(0.05)} initial="hidden" animate="show" className="grid gap-3 p-5 sm:grid-cols-2">
				<Card icon={Eye} title="Who can see your browsing">
					<p>Shirasaya fetches sites through its server, so the sites you visit see the server's address instead of yours. That isn't anonymity:</p>
					<ul className="mt-2 list-disc space-y-1 pl-4 text-mute">
						<li>Whoever runs the Shirasaya server can see which sites you visit.</li>
						<li>Your network can see that you use Shirasaya, and when.</li>
						<li>Sites still see everything you do on them, including sign-ins.</li>
					</ul>
				</Card>
				<Card icon={HardDrive} title="Stored in this browser">
					<p>
						{history} history entries, {searches} searches, {bookmarks} bookmarks. All of it stays on this device; the server never receives it.
					</p>
					<div className="mt-3 flex flex-wrap gap-2">
						<button className={btn} onClick={() => withUndo(["history"], () => useStore.getState().clearHistory(), "History cleared")}>
							<Trash2 size={13} /> History
						</button>
						<button className={btn} onClick={() => (useStore.getState().clearSearchHistory(), toast("Search history cleared"))}>
							<Trash2 size={13} /> Searches
						</button>
						<button
							className={btn}
							onClick={async () => {
								if (!confirm("Remove cookies and storage saved by sites? You'll be signed out of them.")) return;
								await clearProxyData();
								toast("Site data cleared", { kind: "success" });
							}}
						>
							<Cookie size={13} /> Site data
						</button>
					</div>
				</Card>
				<Card icon={Lock} title="Private tabs and workspaces">
					<p>Private tabs keep no history, and their cookies are thrown away when the last private tab closes. {isolated ? `${isolated} workspace${isolated === 1 ? " keeps" : "s keep"} separate cookies.` : "Workspaces can keep separate cookies too."}</p>
					<p className="mt-2 text-mute">Sites' local storage is shared between all tabs for the same site, private or not.</p>
					<div className="mt-3 flex items-center justify-between">
						<span>Open new tabs as private</span>
						<Switch label="Open new tabs as private" checked={st.openPrivateByDefault} onChange={(v) => set({ openPrivateByDefault: v })} />
					</div>
					<div className="mt-2 flex items-center justify-between">
						<span>Save browsing history</span>
						<Switch label="Save browsing history" checked={st.keepHistory} onChange={(v) => set({ keepHistory: v })} />
					</div>
				</Card>
				<Card icon={Ban} title="Blocked for every site">
					<p>Camera, microphone, location, USB, serial, Bluetooth and payments are blocked for proxied pages. Search suggestions only send what you type in the search bar, never your history or bookmarks.</p>
					<div className="mt-3 flex items-center justify-between">
						<span>Search suggestions</span>
						<Switch label="Search suggestions" checked={st.searchSuggestions} onChange={(v) => set({ searchSuggestions: v })} />
					</div>
				</Card>
				<Card icon={Server} title="How the server protects itself">
					<ul className="list-disc space-y-1 pl-4">
						<li>Only connects to public addresses; local networks and the server's own machine are refused.</li>
						<li>Ports: {ports ? ports.join(", ") : "web ports only"}.</li>
						<li>Relay connections are accepted only from Shirasaya's own page, with limits per visitor.</li>
						<li>No page addresses are written to the server's logs.</li>
					</ul>
				</Card>
				<Card icon={Shield} title="What Shirasaya won't do">
					<p>Shirasaya doesn't disguise itself as another site or hide in about:blank pages, and it doesn't get around school or workplace monitoring. If a network blocks Shirasaya, the administrator's rules apply.</p>
				</Card>
			</motion.div>
		</Sheet>
	);
}

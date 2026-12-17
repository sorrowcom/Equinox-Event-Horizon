// Built-in help center and troubleshooting tools.
import { useState } from "react";
import { RefreshCw, Trash2, Activity } from "lucide-react";
import { useStore } from "../state/store";
import { ACTIONS } from "../browser/actions";
import { Kbd } from "../components/ui/primitives";
import { clearProxyData } from "../proxy/engine";
import { toast } from "../components/ui/toast";
import { runDiagnostics, type DiagResult } from "../lib/diagnostics";

export async function resetServiceWorker() {
	const regs = await navigator.serviceWorker?.getRegistrations?.();
	await Promise.all((regs || []).map((r) => r.unregister()));
	toast("Service worker reset. Reloading…");
	setTimeout(() => location.reload(), 600);
}

export function DiagnosticsBlock() {
	const [results, setResults] = useState<DiagResult[] | null>(null);
	const [running, setRunning] = useState(false);
	return (
		<div>
			<button
				disabled={running}
				onClick={async () => {
					setRunning(true);
					setResults(await runDiagnostics());
					setRunning(false);
				}}
				className="flex h-8 items-center gap-2 rounded-[var(--radius-sm)] bg-corona px-3 text-[length:calc(12.5px*var(--text,1))] font-medium text-void hover:bg-white disabled:opacity-60"
			>
				<Activity size={13} /> {running ? "Running checks…" : "Run connection diagnostics"}
			</button>
			{results && (
				<ul className="mt-3 flex flex-col gap-1.5 text-[length:calc(12.5px*var(--text,1))]">
					{results.map((r) => (
						<li key={r.name} className="flex items-start gap-2.5">
							<span className={`mt-1.5 size-1.5 shrink-0 rounded-full ${r.ok ? "bg-ok" : r.warn ? "bg-warn" : "bg-danger"}`} />
							<span className="w-44 shrink-0 text-silver">{r.name}</span>
							<span className="text-mute">{r.detail}</span>
						</li>
					))}
				</ul>
			)}
		</div>
	);
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
	return (
		<section className="border-b border-line px-6 py-5 last:border-0">
			<h3 className="text-[length:calc(14px*var(--text,1))] font-medium">{title}</h3>
			<div className="mt-2 text-[length:calc(13px*var(--text,1))] leading-relaxed text-silver">{children}</div>
		</section>
	);
}

export function HelpContent() {
	const binds = useStore((s) => s.settings.keybinds);
	return (
		<div>
			{!window.isSecureContext && (
				<Section title="This device needs an HTTPS address">
					<p role="alert">
						You opened Shirasaya over plain HTTP, and browsers only run its proxy over HTTPS (or on localhost, on the computer running the server). Pages won't load from this address. On the server's computer, Shirasaya Launcher shows an HTTPS address under Addresses once one is set up; open that one here instead.
					</p>
				</Section>
			)}
			<Section title="Getting started">
				<p>Type an address or a search into the bar on the home page. Each tab loads its site through the Shirasaya server, which fetches the page and returns it to your browser. Your tabs, history, bookmarks and settings stay in this browser.</p>
				<p className="mt-2">Search shortcuts: start a search with <code className="font-mono text-corona">!w</code> for Wikipedia, <code className="font-mono text-corona">!d</code> DuckDuckGo, <code className="font-mono text-corona">!b</code> Bing, <code className="font-mono text-corona">!br</code> Brave.</p>
			</Section>
			<Section title="Keyboard shortcuts">
				<p className="mb-3 text-mute">Your browser reserves Ctrl+T, Ctrl+W and Ctrl+N, so Shirasaya uses Alt instead. Change any shortcut in Settings, Browsing.</p>
				<div className="grid grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2">
					{Object.entries(ACTIONS).map(([k, a]) => (
						<div key={k} className="flex items-center justify-between gap-3">
							<span>{a.label}</span>
							{binds[k] ? <Kbd combo={binds[k]} /> : <span className="text-mute">—</span>}
						</div>
					))}
				</div>
			</Section>
			<Section title="What private tabs do, and don't do">
				<p>Private tabs aren't added to history or restored after a restart, and their cookies live only in memory and are discarded when the last private tab closes.</p>
				<p className="mt-2">They don't make you anonymous. Websites you visit, the server hosting Shirasaya, and your network administrator or internet provider can still see your activity. Some site storage (like localStorage) is shared with normal tabs for the same site.</p>
			</Section>
			<Section title="What works and what doesn't">
				<p>Most news, reference, social, developer and music sites work. Sites that use strict bot detection (Google Search often does), DRM video (Netflix, Disney+), or hardware features may fail. The Website directory shows each site's tested status, and the shield icon in the address bar shows it while you browse.</p>
				<p className="mt-2">Shirasaya is not a VPN and doesn't hide your activity from your network. Use it only where you're allowed to.</p>
			</Section>
			<Section title="Troubleshooting">
				<ul className="list-disc space-y-1 pl-5">
					<li>Pages never load: run diagnostics below. If the service worker check fails, reset it.</li>
					<li>“Server unreachable” on the home page: the Shirasaya server is down or your connection dropped. Shirasaya reconnects automatically when it's back.</li>
					<li>A site looks broken: reload it, then clear proxy site data. If it still fails, open it directly from the menu.</li>
					<li>Everything is slow: switch Graphics to Performance in Settings.</li>
				</ul>
				<div className="mt-4 flex flex-wrap gap-2">
					<button onClick={resetServiceWorker} className="flex h-8 items-center gap-2 rounded-[var(--radius-sm)] px-3 text-[length:calc(12.5px*var(--text,1))] hairline hover:bg-umbra-2">
						<RefreshCw size={13} /> Reset service worker
					</button>
					<button
						onClick={async () => {
							await clearProxyData();
							toast("Proxy site data cleared", { kind: "success" });
						}}
						className="flex h-8 items-center gap-2 rounded-[var(--radius-sm)] px-3 text-[length:calc(12.5px*var(--text,1))] hairline hover:bg-umbra-2"
					>
						<Trash2 size={13} /> Clear proxy site data
					</button>
				</div>
				<div className="mt-4">
					<DiagnosticsBlock />
				</div>
			</Section>
			<Section title="About">
				<p>
					Shirasaya {__APP_VERSION__}. Proxy engine: Scramjet by Mercury Workshop, with the libcurl transport over Wisp. Shirasaya is free software under the GNU AGPL v3; its source is available from the project's GitHub repository.
				</p>
			</Section>
		</div>
	);
}

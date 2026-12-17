// The relays half of the Connection Center. Every figure is a probe this browser made.
import { useState } from "react";
import { RefreshCw, Trash2 } from "lucide-react";
import { useStore } from "../state/store";
import { checkRelays, median, normalizeRelay, useRelays, type Relay } from "../lib/relays";
import { toast } from "../components/ui/toast";

const ago = (t: number) => {
	const s = Math.round((Date.now() - t) / 1000);
	return s < 5 ? "just now" : s < 90 ? `${s} s ago` : `${Math.round(s / 60)} min ago`;
};

function Health({ r, active }: { r: Relay; active: boolean }) {
	const med = median(r.samples);
	const dot = r.state === "healthy" ? "bg-ok" : r.state === "down" ? "bg-danger" : "bg-mute";
	const line =
		r.state === "unchecked"
			? "Not checked yet"
			: r.state === "healthy"
				? `${med} ms median over ${r.samples.length} ${r.samples.length === 1 ? "probe" : "probes"}`
				: `Not answering (${r.failures} ${r.failures === 1 ? "failure" : "failures"} in a row). Next try ${r.retryAt > Date.now() ? `in ${Math.ceil((r.retryAt - Date.now()) / 1000)} s` : "on the next check"}`;
	return (
		<div className="flex min-w-0 items-center gap-3">
			<span className={`size-2 shrink-0 rounded-full ${dot}`} aria-hidden />
			<div className="min-w-0">
				<p className="flex items-center gap-2 truncate text-[length:calc(12.5px*var(--text,1))] text-corona">
					<span className="truncate font-mono">{r.url}</span>
					{active && <span className="shrink-0 rounded-full bg-corona px-1.5 text-[length:calc(10.5px*var(--text,1))] font-medium text-void">In use</span>}
				</p>
				<p className="mt-0.5 text-[length:calc(11.5px*var(--text,1))] text-mute">
					{r.source}. {line}
					{r.checkedAt ? `. Checked ${ago(r.checkedAt)}` : ""}
				</p>
			</div>
		</div>
	);
}

export function RelaysSection() {
	const { relays, active, switches, checking } = useRelays();
	const mine = useStore((s) => s.settings.relays);
	const set = useStore((s) => s.setSettings);
	const [draft, setDraft] = useState("");
	const add = () => {
		const url = normalizeRelay(draft);
		if (!url) return void toast("Enter a relay address that starts with wss://, like wss://shirasaya.example.org/wisp/.", { kind: "error" });
		if (relays.some((r) => r.url === url)) return void toast("That relay is already in the list.");
		set({ relays: [...mine, url].slice(0, 8) });
		setDraft("");
	};
	return (
		<section aria-label="Relays">
			<div className="flex items-baseline gap-3">
				<h3 className="text-[length:calc(13px*var(--text,1))] font-medium text-corona">Relays</h3>
				<p className="mr-auto text-[length:calc(11.5px*var(--text,1))] text-mute">Pages travel through one relay. If it stops answering, Shirasaya moves open tabs to the fastest healthy one.</p>
				<button onClick={() => checkRelays(true)} disabled={checking} className="flex h-7 shrink-0 items-center gap-1.5 rounded-[var(--radius-sm)] px-2 text-[length:calc(12px*var(--text,1))] text-silver hover:bg-umbra-2 disabled:opacity-50">
					<RefreshCw size={12} className={checking ? "animate-spin" : ""} /> Check now
				</button>
			</div>
			<ul className="mt-3 divide-y divide-line rounded-[var(--radius-md)] bg-umbra-2/60 hairline">
				{relays.map((r) => (
					<li key={r.url} className="flex items-center gap-2 px-3.5 py-2.5">
						<Health r={r} active={r.url === active} />
						{r.source === "Added by you" && (
							<button onClick={() => set({ relays: mine.filter((u) => u !== r.url) })} aria-label={`Remove ${r.url}`} className="ml-auto grid size-7 shrink-0 place-items-center rounded-[var(--radius-sm)] text-mute hover:bg-penumbra hover:text-corona">
								<Trash2 size={13} />
							</button>
						)}
					</li>
				))}
				{!relays.length && <li className="px-3.5 py-3 text-[length:calc(12px*var(--text,1))] text-mute">Checking relays...</li>}
			</ul>
			<form
				className="mt-3 flex gap-2"
				onSubmit={(e) => {
					e.preventDefault();
					add();
				}}
			>
				<input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="wss://another-equinox.example/wisp/" aria-label="Backup relay address" className="h-8 flex-1 rounded-[var(--radius-sm)] bg-umbra-2 px-3 font-mono text-[length:calc(12px*var(--text,1))] outline-none hairline focus:bg-penumbra" />
				<button disabled={!draft.trim()} className="h-8 rounded-[var(--radius-sm)] px-3 text-[length:calc(12.5px*var(--text,1))] text-corona hairline hover:bg-umbra-2 disabled:opacity-40">
					Add backup relay
				</button>
			</form>
			<p className="mt-1.5 text-[length:calc(11.5px*var(--text,1))] leading-relaxed text-mute">
				Only add Shirasaya servers you run or are allowed to use. That server must list {location.origin} in its SHIRASAYA_ALLOWED_ORIGINS, or it will refuse the connection. A relay sees the sites you visit through it.
			</p>
			{switches.length > 0 && (
				<details className="mt-3 text-[length:calc(12px*var(--text,1))] text-silver">
					<summary className="cursor-pointer text-mute">Relay changes ({switches.length})</summary>
					<ul className="mt-1.5 space-y-1">
						{switches.map((s) => (
							<li key={s.at}>
								{new Date(s.at).toLocaleTimeString()}: {s.why}. Moved to <span className="font-mono">{s.to}</span>
							</li>
						))}
					</ul>
				</details>
			)}
		</section>
	);
}

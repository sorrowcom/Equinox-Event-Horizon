// Connection Center: relay health measured in this browser (always shown), then the server's own
// stats from /api/admin/stats. The admin token is kept in this component's memory only (never saved).
import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Server, KeyRound, RefreshCw } from "lucide-react";
import { RelaysSection } from "./Relays";
import { Sheet } from "../components/ui/primitives";
import { rise, stagger } from "../lib/motion";

type Sample = { t: number; sockets: number; rss: number; rps: number; cpu: number };
type Stats = {
	version: string;
	uptime: number;
	node: string;
	platform: string;
	memory: { rss: number; heapUsed: number };
	connections: { active: number; totalOpened: number; uniqueClients: number };
	limits: { perIp: number; total: number; httpRatePerMin: number };
	counters?: { requests: number; rateLimited: number; rejectedUpgrades: Record<string, number> };
	history?: Sample[];
};

const mb = (b: number) => `${Math.round(b / 1048576)} MB`;
const dur = (s: number) => (s < 3600 ? `${Math.floor(s / 60)} min` : s < 86400 ? `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min` : `${Math.floor(s / 86400)} d ${Math.floor((s % 86400) / 3600)} h`);

/** One series as a filled line; the latest value is labelled, the rest is shape. */
function Spark({ data, label, format }: { data: number[]; label: string; format: (v: number) => string }) {
	const w = 220;
	const h = 54;
	const max = Math.max(1, ...data);
	const pts = data.map((v, i) => [data.length < 2 ? w : (i / (data.length - 1)) * w, h - 4 - (v / max) * (h - 10)]);
	const line = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("");
	const last = data.at(-1) ?? 0;
	return (
		<motion.figure variants={rise} className="rounded-[var(--radius-md)] bg-umbra-2/60 p-3 hairline">
			<figcaption className="flex items-baseline justify-between">
				<span className="text-[length:calc(12px*var(--text,1))] text-mute">{label}</span>
				<span className="text-[length:calc(16px*var(--text,1))] font-medium tabular-nums text-corona">{format(last)}</span>
			</figcaption>
			<svg viewBox={`0 0 ${w} ${h}`} className="mt-2 h-[54px] w-full" preserveAspectRatio="none" role="img" aria-label={`${label}, last 10 minutes. Now ${format(last)}, peak ${format(max)}.`}>
				{data.length > 1 && (
					<>
						<path d={`${line}L${w},${h}L0,${h}Z`} fill="var(--color-silver)" opacity="0.08" />
						<motion.path d={line} fill="none" stroke="var(--color-silver)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.8 }} />
					</>
				)}
			</svg>
		</motion.figure>
	);
}

export default function ServerDashboard({ open, onClose }: { open: boolean; onClose: () => void }) {
	const [token, setToken] = useState("");
	const [draft, setDraft] = useState("");
	const [stats, setStats] = useState<Stats | null>(null);
	const [error, setError] = useState("");
	const timer = useRef(0);
	useEffect(() => {
		if (!open) {
			setToken("");
			setStats(null);
			return;
		}
		if (!token) return;
		const load = async () => {
			try {
				const r = await fetch("/api/admin/stats", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
				if (r.status === 404) throw new Error("The dashboard is turned off on this server. Set SHIRASAYA_ADMIN_TOKEN (at least 24 characters) and restart it. The desktop launcher sets one for you.");
				if (r.status === 401) throw new Error("That token isn't right. Copy it again from the launcher or the server's environment.");
				if (!r.ok) throw new Error(`The server answered ${r.status}. Try again in a moment.`);
				setStats(await r.json());
				setError("");
			} catch (e) {
				setError(e instanceof TypeError ? "Couldn't reach the server. Check that it's running." : (e as Error).message);
				if (!(e instanceof TypeError)) setToken("");
			}
		};
		load();
		timer.current = window.setInterval(load, 5000);
		return () => clearInterval(timer.current);
	}, [open, token]);
	const h = stats?.history || [];
	return (
		<Sheet open={open} onClose={onClose} title="Connection Center" icon={Server} width={760}>
			<div className="p-5">
				<RelaysSection />
				<h3 className="mb-1 mt-6 text-[length:calc(13px*var(--text,1))] font-medium text-corona">This server</h3>
				{!stats ? (
					<form
						onSubmit={(e) => {
							e.preventDefault();
							setToken(draft.trim());
							setDraft("");
						}}
						className="mx-auto max-w-[420px] py-5 text-center"
					>
						<KeyRound size={22} strokeWidth={1.5} className="mx-auto text-silver" />
						<h3 className="mt-3 text-[length:calc(15px*var(--text,1))] font-medium text-corona">Enter the admin token</h3>
						<p className="mt-1.5 text-[length:calc(12.5px*var(--text,1))] leading-relaxed text-mute">The launcher shows it under Server. Shirasaya keeps it only while this panel is open.</p>
						<div className="mt-4 flex gap-2">
							<input type="password" autoComplete="off" value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Admin token" className="h-9 flex-1 rounded-[var(--radius-sm)] bg-umbra-2 px-3 font-mono text-[length:calc(12.5px*var(--text,1))] outline-none hairline focus:bg-penumbra" />
							<button disabled={!draft.trim()} className="h-9 rounded-[var(--radius-sm)] bg-corona px-3.5 text-[length:calc(13px*var(--text,1))] font-medium text-void disabled:opacity-40">
								Open dashboard
							</button>
						</div>
						{error && (
							<p role="alert" className="mt-3 text-[length:calc(12.5px*var(--text,1))] text-danger">
								{error}
							</p>
						)}
					</form>
				) : (
					<motion.div variants={stagger(0.04)} initial="hidden" animate="show">
						<motion.div variants={rise} className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-[length:calc(12.5px*var(--text,1))] text-silver">
							<span className="flex items-center gap-1.5">
								<span className="size-1.5 rounded-full bg-ok" /> Running for {dur(stats.uptime)}
							</span>
							<span>Shirasaya {stats.version}</span>
							<span>Node {stats.node}</span>
							<span>{stats.platform}</span>
							<span className="ml-auto flex items-center gap-1.5 text-mute">
								<RefreshCw size={11} /> Every 5 seconds
							</span>
						</motion.div>
						<div className="grid gap-3 sm:grid-cols-2">
							<Spark label="Open relay connections" data={h.map((s) => s.sockets)} format={(v) => String(v)} />
							<Spark label="Requests per second" data={h.map((s) => s.rps)} format={(v) => v.toFixed(1)} />
							<Spark label="CPU (one core)" data={h.map((s) => s.cpu)} format={(v) => `${Math.round(v)}%`} />
							<Spark label="Memory" data={h.map((s) => s.rss)} format={mb} />
						</div>
						{error && <p className="mt-3 text-[length:calc(12.5px*var(--text,1))] text-warn">{error}</p>}
						<motion.dl variants={rise} className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 rounded-[var(--radius-md)] bg-umbra-2/60 p-4 text-[length:calc(12.5px*var(--text,1))] hairline sm:grid-cols-3">
							{[
								["Visitors connected", stats.connections.uniqueClients],
								["Connections since start", stats.connections.totalOpened],
								["Requests since start", stats.counters?.requests ?? "Not reported"],
								["Requests rate-limited", stats.counters?.rateLimited ?? "Not reported"],
								["Relay connections refused", stats.counters ? Object.values(stats.counters.rejectedUpgrades).reduce((a, b) => a + b, 0) : "Not reported"],
								["Limits", `${stats.limits.perIp} per visitor, ${stats.limits.total} total`],
							].map(([k, v]) => (
								<div key={k as string}>
									<dt className="text-mute">{k}</dt>
									<dd className="mt-0.5 tabular-nums text-corona">{v}</dd>
								</div>
							))}
						</motion.dl>
					</motion.div>
				)}
			</div>
		</Sheet>
	);
}

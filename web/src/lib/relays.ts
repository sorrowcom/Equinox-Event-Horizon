// Relay health and failover. Candidates are only relays someone configured: this server's own,
// backups its operator lists in SHIRASAYA_RELAYS, and ones the user added. Nothing is discovered or
// invented. Every number shown comes from a real probe made in this browser.
import { create } from "zustand";
import { measureRelay, ownWispUrl, setRelay } from "../proxy/engine";
import { useStore } from "../state/store";
import { useStatus } from "./status";

export type RelaySource = "This server" | "Listed by this server" | "Added by you";
export type Relay = {
	url: string;
	source: RelaySource;
	state: "unchecked" | "healthy" | "down";
	/** Milliseconds to the relay's first Wisp message, newest last (up to 20). */
	samples: number[];
	failures: number;
	/** Circuit breaker: no probes before this time. */
	retryAt: number;
	checkedAt: number | null;
};
export type RelaySwitch = { at: number; from: string; to: string; why: string };

export const useRelays = create<{ relays: Relay[]; active: string; switches: RelaySwitch[]; checking: boolean }>(() => ({ relays: [], active: "", switches: [], checking: false }));

/** After n straight failures a relay rests 2^n seconds, at most 2 minutes, before it's probed again. */
export const backoffMs = (failures: number) => Math.min(120_000, 1000 * 2 ** failures);

export const median = (xs: number[]) => {
	if (!xs.length) return null;
	const s = [...xs].sort((a, b) => a - b);
	return s[Math.floor(s.length / 2)];
};

/** Accepts wss:// relays (ws:// only on localhost). Returns the normalised URL, or null. */
export function normalizeRelay(input: string): string | null {
	try {
		const u = new URL(input.trim());
		const local = ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
		if (!(u.protocol === "wss:" || (u.protocol === "ws:" && local)) || u.username || u.password) return null;
		if (u.pathname === "/") u.pathname = "/wisp/";
		return u.href;
	} catch {
		return null;
	}
}

function candidates(): { url: string; source: RelaySource }[] {
	const out = new Map<string, RelaySource>([[ownWispUrl(), "This server"]]);
	for (const u of useStatus.getState().relays || []) if (normalizeRelay(u) && !out.has(u)) out.set(u, "Listed by this server");
	for (const u of useStore.getState().settings.relays) if (!out.has(u)) out.set(u, "Added by you");
	return [...out].map(([url, source]) => ({ url, source }));
}

function sync() {
	const old = new Map(useRelays.getState().relays.map((r) => [r.url, r]));
	const relays = candidates().map(({ url, source }) => ({ ...(old.get(url) || { url, state: "unchecked" as const, samples: [], failures: 0, retryAt: 0, checkedAt: null }), source }));
	useRelays.setState({ relays, active: useRelays.getState().active || ownWispUrl() });
}

/** Keeps the active relay while it's healthy; otherwise moves to the healthy one that answered fastest. */
function choose(why: string) {
	const { relays, active } = useRelays.getState();
	const cur = relays.find((r) => r.url === active);
	if (cur?.state === "healthy") return false;
	const best = relays.filter((r) => r.state === "healthy").sort((a, b) => (median(a.samples) ?? 1e9) - (median(b.samples) ?? 1e9))[0];
	if (!best || best.url === active) return false;
	setRelay(best.url);
	useRelays.setState((s) => ({ active: best.url, switches: [{ at: Date.now(), from: active, to: best.url, why }, ...s.switches].slice(0, 20) }));
	return true;
}

let inFlight: Promise<boolean> | null = null;
/** Probes every relay whose circuit is closed (all of them with force). Resolves true if it switched relays. */
export function checkRelays(force = false): Promise<boolean> {
	// A forced check (the list changed, or a page failed) mustn't be swallowed by one already running.
	if (inFlight) return force ? inFlight.then(() => checkRelays(true)) : inFlight;
	sync();
	useRelays.setState({ checking: true });
	inFlight = (async () => {
		const now = Date.now();
		const results = await Promise.all(useRelays.getState().relays.map(async (r) => (force || r.retryAt <= now ? [r.url, await measureRelay(r.url, 5000)] : null) as [string, number | null] | null));
		const byUrl = new Map(results.filter((x): x is [string, number | null] => !!x));
		useRelays.setState((s) => ({
			relays: s.relays.map((r) => {
				if (!byUrl.has(r.url)) return r;
				const ms = byUrl.get(r.url)!;
				const at = Date.now();
				return ms === null ? { ...r, state: "down", failures: r.failures + 1, retryAt: at + backoffMs(r.failures + 1), checkedAt: at } : { ...r, state: "healthy", samples: [...r.samples, ms].slice(-20), failures: 0, retryAt: 0, checkedAt: at };
			}),
		}));
		const cur = useRelays.getState().relays.find((r) => r.url === useRelays.getState().active);
		return choose(cur ? `${cur.source === "This server" ? "This server's relay" : "The relay"} stopped answering` : "Relay list changed");
	})().finally(() => {
		inFlight = null;
		useRelays.setState({ checking: false });
	});
	return inFlight;
}

/** Use when a page failed: true if the active relay (possibly a new one after failover) is answering. */
export async function ensureRelay() {
	await checkRelays(true);
	const { relays, active } = useRelays.getState();
	return relays.find((r) => r.url === active)?.state === "healthy";
}

let timer = 0;
export function startRelayMonitor() {
	if (timer) return;
	const tick = () => {
		if (!document.hidden) checkRelays();
		// Probe often while something is down, rarely while all is well.
		timer = window.setTimeout(tick, useRelays.getState().relays.some((r) => r.state === "down") ? 5_000 : 30_000);
	};
	tick();
	useStore.subscribe((s, p) => s.settings.relays !== p.settings.relays && checkRelays(true));
	useStatus.subscribe((s, p) => s.relays?.join() !== p.relays?.join() && checkRelays(true));
}

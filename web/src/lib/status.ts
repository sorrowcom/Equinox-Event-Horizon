// Server status polling with reconnect detection. One shared poller for the whole app.
import { useEffect, useState } from "react";
import { create } from "zustand";

type Status = { online: boolean; checked: boolean; latency: number | null; version?: string; bootId?: string; restarted: boolean; load?: string; relays?: string[] };
export const useStatus = create<Status>(() => ({ online: false, checked: false, latency: null, restarted: false }));

let timer = 0;
let started = false;

export async function checkServer(): Promise<boolean> {
	const t0 = performance.now();
	try {
		const r = await fetch("/api/status", { cache: "no-store", signal: AbortSignal.timeout(5000) });
		const d = await r.json();
		const prev = useStatus.getState();
		useStatus.setState({
			online: r.ok,
			checked: true,
			latency: Math.round(performance.now() - t0),
			version: d.version,
			bootId: d.bootId,
			load: d.load,
			relays: Array.isArray(d.relays) ? d.relays.filter((r: unknown) => typeof r === "string").slice(0, 8) : [],
			restarted: !!prev.bootId && prev.bootId !== d.bootId,
		});
		return r.ok;
	} catch {
		useStatus.setState({ online: false, checked: true, latency: null });
		return false;
	}
}

function schedule() {
	clearTimeout(timer);
	// Poll slowly when healthy, quickly while reconnecting; never while the tab is hidden.
	const delay = useStatus.getState().online ? 30_000 : 4_000;
	timer = window.setTimeout(async () => {
		if (!document.hidden) await checkServer();
		schedule();
	}, delay);
}

export function startStatusPolling() {
	if (started) return;
	started = true;
	checkServer().then(schedule);
	addEventListener("online", () => checkServer());
	document.addEventListener("visibilitychange", () => !document.hidden && checkServer());
}

export function useServerStatus() {
	const s = useStatus();
	const [, force] = useState(0);
	useEffect(() => {
		startStatusPolling();
		force(1);
	}, []);
	return s;
}

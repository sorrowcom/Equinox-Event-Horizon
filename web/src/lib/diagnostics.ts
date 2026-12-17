// Connection diagnostics: each check reports what it actually measured.
import { engineState, serviceWorkerSupported, startEngine } from "../proxy/engine";

export type DiagResult = { name: string; ok: boolean; warn?: boolean; detail: string };

async function timed<T>(fn: () => Promise<T>): Promise<[T, number]> {
	const t = performance.now();
	const v = await fn();
	return [v, Math.round(performance.now() - t)];
}

export async function runDiagnostics(): Promise<DiagResult[]> {
	const out: DiagResult[] = [];
	out.push({ name: "Secure context", ok: window.isSecureContext, detail: window.isSecureContext ? "HTTPS or localhost" : "Plain HTTP: browsers only run the proxy over HTTPS or on localhost. Open Shirasaya through its HTTPS address (Shirasaya Launcher shows it under Addresses)." });
	out.push({ name: "Service workers", ok: serviceWorkerSupported(), detail: serviceWorkerSupported() ? "Supported" : "Unavailable in this browser or mode (some private windows disable them)" });
	try {
		const [r, ms] = await timed(() => fetch("/api/health", { cache: "no-store", signal: AbortSignal.timeout(6000) }));
		const d = await r.json();
		out.push({ name: "Server", ok: r.ok, detail: `${r.status} in ${ms} ms, version ${d.version}, up ${d.uptime}s` });
	} catch (e) {
		out.push({ name: "Server", ok: false, detail: `Unreachable: ${(e as Error).message}` });
	}
	try {
		const [ok, ms] = await timed(
			() =>
				new Promise<boolean>((resolve) => {
					const ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/wisp/`);
					ws.binaryType = "arraybuffer";
					const t = setTimeout(() => (ws.close(), resolve(false)), 6000);
					ws.onmessage = () => (clearTimeout(t), ws.close(), resolve(true));
					ws.onerror = () => (clearTimeout(t), resolve(false));
				}),
		);
		out.push({ name: "Wisp relay (WebSocket)", ok, detail: ok ? `Connected in ${ms} ms` : "Couldn't open the WebSocket. A firewall or reverse proxy may be blocking WebSocket upgrades." });
	} catch {
		out.push({ name: "Wisp relay (WebSocket)", ok: false, detail: "WebSocket unavailable" });
	}
	const reg = await navigator.serviceWorker?.getRegistration?.("/");
	out.push({ name: "Service worker state", ok: !!reg?.active, warn: !reg?.active, detail: reg?.active ? `Active (${reg.active.scriptURL.replace(location.origin, "")})` : "Not registered yet; it registers on first page load" });
	try {
		const [, ms] = await timed(() => startEngine());
		out.push({ name: "Proxy engine", ok: true, detail: `Ready (${ms} ms)` });
	} catch {
		out.push({ name: "Proxy engine", ok: false, detail: engineState().error || "Failed to start" });
	}
	return out;
}

export type Failure = { kind: "server" | "relay" | "site"; title: string; detail: string };

/** Works out which link failed when a proxied page doesn't load: browser→server, browser→relay, or server→site. */
export async function explainFailure(url: string, raw: string): Promise<Failure> {
	const { checkServer } = await import("./status");
	const { probeRelay } = await import("../proxy/engine");
	let host = url;
	try {
		host = new URL(url).hostname;
	} catch {}
	if (!(await checkServer()))
		return {
			kind: "server",
			title: "Shirasaya can't reach its server",
			detail: "The page couldn't load because the Shirasaya server isn't answering. If you use the Shirasaya Launcher, check that the server shows Running, then try again.",
		};
	if (!(await probeRelay()))
		return {
			kind: "relay",
			title: "The relay connection is blocked",
			detail: "The Shirasaya server is running, but the browser couldn't open a WebSocket to its relay (/wisp/). A firewall, antivirus web shield, browser extension or reverse proxy may be blocking WebSockets. Allow WebSocket connections to this address, then try again.",
		};
	return {
		kind: "site",
		title: `The Shirasaya server couldn't connect to ${host}`,
		detail: `The relay is working, but the server couldn't open a connection to ${host}. The site may be down, unreachable from the server's network, or on an address the relay refuses (local and private networks, and ports other than the allowed ones). Details: ${raw}`,
	};
}

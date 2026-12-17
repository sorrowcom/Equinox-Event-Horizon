// Scramjet proxy engine: service worker registration, runtime loading, transport and frames.
// Mirrors @mercuryworkshop/proxy-bootstrap's client, but every file is served by our own server.

/* eslint-disable @typescript-eslint/no-explicit-any */
export type ScramFrame = {
	element: HTMLIFrameElement;
	go(url: string): void;
	back(): void;
	forward(): void;
	reload(): void;
	hooks: any;
	prefix: string;
};

type EngineState = "idle" | "starting" | "ready" | "error";

const PATHS = {
	sw: "/sw.js",
	wisp: "/wisp/",
	scramjet: "/scram/scramjet.js",
	wasm: "/scram/scramjet.wasm",
	controllerApi: "/controller/controller.api.js",
	controllerInject: "/controller/controller.inject.js",
	utils: "/scramutils/scramjet-utils.js",
	libcurl: "/libcurl/index.js",
};

let controller: any = null;
let starting: Promise<any> | null = null;
let state: EngineState = "idle";
let lastError = "";
const listeners = new Set<(s: EngineState) => void>();

function setState(s: EngineState) {
	state = s;
	listeners.forEach((l) => l(s));
}
export const engineState = () => ({ state, error: lastError });
export function onEngineState(fn: (s: EngineState) => void) {
	listeners.add(fn);
	return () => listeners.delete(fn);
}

function loadScript(src: string) {
	if (document.querySelector(`script[data-eqx="${src}"]`)) return Promise.resolve();
	return new Promise<void>((resolve, reject) => {
		const s = document.createElement("script");
		s.src = src;
		s.dataset.eqx = src;
		s.onload = () => resolve();
		s.onerror = () => reject(new Error(`Failed to load ${src}`));
		document.head.appendChild(s);
	});
}

export function serviceWorkerSupported() {
	return "serviceWorker" in navigator && window.isSecureContext;
}

async function registerSw(): Promise<ServiceWorker> {
	if (!("serviceWorker" in navigator)) throw new Error("This browser does not support service workers, which Shirasaya needs to proxy pages.");
	if (!window.isSecureContext) throw new Error("This address is plain HTTP, so the browser won't run the proxy here (it needs HTTPS, or localhost on the server's own computer). Open Shirasaya through its HTTPS address instead: Shirasaya Launcher shows it under Addresses.");
	// A service worker left on this origin by another app (another proxy run on the same port, for
	// example) would intercept Shirasaya's requests. Remove any registration that isn't ours.
	const regs = await navigator.serviceWorker.getRegistrations().catch(() => [] as readonly ServiceWorkerRegistration[]);
	await Promise.all(
		regs.filter((r) => {
			const w = r.active || r.waiting || r.installing;
			return w && new URL(w.scriptURL).pathname !== PATHS.sw;
		}).map((r) => r.unregister()),
	);
	let reg: ServiceWorkerRegistration;
	try {
		reg = await navigator.serviceWorker.register(PATHS.sw, { type: "classic", updateViaCache: "none", scope: "/" });
	} catch (e) {
		throw new Error(`The browser refused to start Shirasaya's service worker (${(e as Error).message}). Site data may be blocked for this address: allow cookies and site data for it, or leave private browsing mode.`);
	}
	const ready = await Promise.race([navigator.serviceWorker.ready, new Promise<null>((r) => setTimeout(() => r(null), 15_000))]);
	if (!ready) throw new Error("Shirasaya's service worker didn't start within 15 seconds. Reload the page; if it keeps happening, run the connection check in Help.");
	if (reg.active) return reg.active;
	const sw = reg.installing || reg.waiting;
	if (!sw) throw new Error("Service worker failed to install.");
	await new Promise<void>((resolve) => {
		if (sw.state === "activated") return resolve();
		sw.addEventListener("statechange", function on() {
			if (sw.state === "activated") {
				sw.removeEventListener("statechange", on);
				resolve();
			}
		});
	});
	return reg.active!;
}

/** Opens a WebSocket to a relay and times its first Wisp message. Resolves the milliseconds taken, or null if it didn't answer. */
export function measureRelay(url: string, timeoutMs = 5000): Promise<number | null> {
	return new Promise((resolve) => {
		let ws: WebSocket;
		const t0 = performance.now();
		try {
			ws = new WebSocket(url);
		} catch {
			return resolve(null);
		}
		ws.binaryType = "arraybuffer";
		const done = (ms: number | null) => {
			clearTimeout(t);
			try {
				ws.close();
			} catch {}
			resolve(ms);
		};
		const t = setTimeout(() => done(null), timeoutMs);
		ws.onmessage = () => done(Math.round(performance.now() - t0));
		ws.onerror = () => done(null);
		ws.onclose = () => done(null);
	});
}

/** Resolves true if the active relay answered. */
export const probeRelay = (timeoutMs = 5000) => measureRelay(wispUrl(), timeoutMs).then((ms) => ms !== null);

/** If the frame is showing Scramjet's internal error page, returns its message. */
export function frameError(element: HTMLIFrameElement): string | null {
	try {
		const text = element.contentDocument?.body?.innerText?.trim() || "";
		const m = /^Internal Service Worker Error:?\s*([\s\S]{0,400})/.exec(text);
		return m ? m[1].trim() || "Unknown error" : null;
	} catch {
		return null;
	}
}

export function ownWispUrl() {
	return `${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}${PATHS.wisp}`;
}
let activeWisp = "";
/** The relay pages are proxied through now: this server's own unless failover moved it. */
export const wispUrl = () => activeWisp || ownWispUrl();

const newTransport = () => new (window as any).LibcurlTransport.LibcurlClient({ wisp: wispUrl() });

/** Moves every controller (and so every open frame) to another relay without reloading the tabs. */
export function setRelay(url: string) {
	activeWisp = url === ownWispUrl() ? "" : url;
	for (const c of [controller, ...sessions.values()]) c?.setTransport?.(newTransport());
}

function makeController(sw: ServiceWorker, extra: Record<string, unknown> = {}) {
	const w = window as any;
	const transport = newTransport();
	return new w.$scramjetController.Controller({ serviceworker: sw, transport, ...extra });
}

export async function startEngine(): Promise<any> {
	if (controller) return controller;
	if (starting) return starting;
	setState("starting");
	starting = (async () => {
		const sw = await registerSw();
		await loadScript(PATHS.scramjet);
		await loadScript(PATHS.controllerApi);
		await Promise.all([loadScript(PATHS.utils), loadScript(PATHS.libcurl)]);
		const w = window as any;
		const cfg = w.$scramjetController.config;
		cfg.injectPath = PATHS.controllerInject;
		cfg.wasmPath = PATHS.wasm;
		cfg.scramjetPath = PATHS.scramjet;
		controller = makeController(sw);
		await controller.wait?.();
		setState("ready");
		return controller;
	})().catch((err) => {
		starting = null;
		lastError = err instanceof Error ? err.message : String(err);
		setState("error");
		throw err;
	});
	return starting;
}

/**
 * Private tabs and isolated workspaces each get their own controller, with its own URL prefix and a
 * cookie jar that is never written to disk, so their cookies never reach normal tabs or each other.
 * "private" is discarded when the last private tab closes; a workspace's jar lasts until reload.
 * shortcut: site localStorage/IndexedDB still uses the shared per-origin storage that Scramjet
 * scopes per site; upgrade when Scramjet exposes per-controller storage isolation.
 */
const sessions = new Map<string, any>();
export async function getController(session: string | null) {
	const main = await startEngine();
	if (!session) return main;
	let c = sessions.get(session);
	if (!c) {
		const sw = navigator.serviceWorker.controller || (await navigator.serviceWorker.ready).active!;
		c = makeController(sw, { config: { prefix: `/~/${session.replace(/[^a-z0-9-]/gi, "")}/` } });
		await c.wait?.();
		c.persistCookies = async () => {};
		sessions.set(session, c);
	}
	return c;
}

export function endSession(session = "private") {
	const c = sessions.get(session);
	if (!c) return;
	try {
		c.cookieJar?.clear?.();
	} catch {}
	sessions.delete(session);
}
export const endPrivateSession = () => endSession("private");

/** The cookie session a tab belongs to: null (shared), "private", or an isolated workspace's own. */
export function sessionFor(tab: { private: boolean; workspaceId: string }, isolated: boolean): string | null {
	return tab.private ? "private" : isolated ? `w-${tab.workspaceId}` : null;
}

export type FrameCallbacks = {
	onUrl: (url: string) => void;
	onNewTab: (url: string) => void;
	onLoad: () => void;
};

export async function createFrame(element: HTMLIFrameElement, session: string | null, cb: FrameCallbacks): Promise<ScramFrame> {
	const ctrl = await getController(session);
	const u = (window as any).$scramjetUtils;
	const plugins = [
		new u.HttpCachePlugin(),
		new u.UrlWatcherPlugin((url: string) => cb.onUrl(url)),
		new u.CatchEscapedLinksPlugin((url: URL) => {
			cb.onNewTab(url.href);
			// Keep the escaped navigation inside Shirasaya.
			return new URL(`/?open=${encodeURIComponent(url.href)}`, location.origin);
		}),
		new u.EventHandlerPlugin(),
		new u.LinkHandlerPlugin((url: string) => cb.onNewTab(url)),
	];
	const frame: ScramFrame = ctrl.createFrame(element, { plugins });
	element.addEventListener("load", () => cb.onLoad());
	return frame;
}

/** Reads title and favicon from a proxied (same-origin) frame. Returns real (unproxied) favicon URL when possible. */
export function readFrameMeta(element: HTMLIFrameElement): { title?: string; favicon?: string } {
	try {
		const doc = element.contentDocument;
		if (!doc) return {};
		const title = doc.title || undefined;
		const link = doc.querySelector<HTMLLinkElement>('link[rel~="icon"]');
		// The href property returns the proxied URL, which the service worker can load.
		const favicon = link?.href || undefined;
		return { title, favicon };
	} catch {
		return {};
	}
}

export async function clearProxyData() {
	const keys = await caches.keys();
	await Promise.all(keys.filter((k) => !k.startsWith("equinox-shell-")).map((k) => caches.delete(k)));
	const dbs = (await (indexedDB as any).databases?.()) || [];
	await Promise.all(
		dbs
			.map((d: { name?: string }) => d.name)
			.filter((n: string | undefined) => n && !n.startsWith("equinox"))
			.map((n: string) => new Promise((r) => {
				const req = indexedDB.deleteDatabase(n);
				req.onsuccess = req.onerror = req.onblocked = () => r(null);
			})),
	);
}

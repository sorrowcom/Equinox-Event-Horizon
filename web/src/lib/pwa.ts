// PWA install prompt and standalone window.
type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let deferred: BIPEvent | null = null;

addEventListener("beforeinstallprompt", (e) => {
	e.preventDefault();
	deferred = e as BIPEvent;
});

export const canInstall = () => !!deferred;
export const isStandalone = () => matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

export async function promptInstall() {
	if (!deferred) return;
	await deferred.prompt();
	deferred = null;
}

/** A plain popup of Shirasaya itself (same origin, same identity), for people who prefer a separate window. */
export function openStandaloneWindow() {
	const w = Math.min(1440, screen.availWidth - 80);
	const h = Math.min(900, screen.availHeight - 80);
	const win = window.open(location.origin + "/", "equinox-window", `popup,width=${w},height=${h},left=40,top=40`);
	if (!win) {
		import("../components/ui/toast").then(({ toast }) => toast("Your browser blocked the window. Allow popups for this site and try again.", { kind: "error", ttl: 6000 }));
	}
}

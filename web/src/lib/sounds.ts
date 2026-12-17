// Interface sounds: a short tap when you press a button, tab, switch or menu item. Synthesised with
// the Web Audio API, so there are no sound files to load. Off by default; never plays for pages
// inside tabs (their clicks don't reach Shirasaya's document anyway).
import { useStore, type SoundProfile } from "../state/store";

let ctx: AudioContext | null = null;

function audio() {
	if (!ctx) ctx = new AudioContext();
	if (ctx.state === "suspended") void ctx.resume();
	return ctx;
}

/** Plays one tap in the given profile. `high` is a little brighter, used for switches turning on. */
export function playTap(profile: SoundProfile, volume: number, high = false) {
	if (profile === "off" || volume <= 0) return;
	const a = audio();
	const t = a.currentTime;
	const out = a.createGain();
	out.connect(a.destination);
	const tone = (type: OscillatorType, from: number, to: number, peak: number, length: number) => {
		const o = a.createOscillator();
		const g = a.createGain();
		o.type = type;
		o.frequency.setValueAtTime(from, t);
		o.frequency.exponentialRampToValueAtTime(to, t + length);
		g.gain.setValueAtTime(0.0001, t);
		g.gain.exponentialRampToValueAtTime(peak * volume, t + 0.004);
		g.gain.exponentialRampToValueAtTime(0.0001, t + length);
		o.connect(g).connect(out);
		o.start(t);
		o.stop(t + length + 0.02);
	};
	const lift = high ? 1.26 : 1;
	if (profile === "soft") tone("sine", 900 * lift, 620 * lift, 0.12, 0.06);
	else if (profile === "glass") {
		tone("triangle", 1900 * lift, 1850 * lift, 0.07, 0.16);
		tone("sine", 2850 * lift, 2800 * lift, 0.035, 0.11);
	} else {
		// Wood: a click of filtered noise over a low knock.
		const n = a.createBuffer(1, Math.floor(a.sampleRate * 0.03), a.sampleRate);
		const d = n.getChannelData(0);
		for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
		const src = a.createBufferSource();
		const bp = a.createBiquadFilter();
		const g = a.createGain();
		src.buffer = n;
		bp.type = "bandpass";
		bp.frequency.value = 1500 * lift;
		bp.Q.value = 4;
		g.gain.value = 0.5 * volume;
		src.connect(bp).connect(g).connect(out);
		src.start(t);
		tone("sine", 420 * lift, 300 * lift, 0.1, 0.07);
	}
}

const TARGETS = 'button, [role="button"], [role="switch"], [role="tab"], [role="menuitem"], [role="option"], a[href], summary';

/** Listens for presses anywhere in Shirasaya and plays the chosen sound. Returns a cleanup. */
export function installSounds() {
	const onClick = (e: MouseEvent) => {
		const { sounds, soundVolume } = useStore.getState().settings;
		if (sounds === "off") return;
		const el = (e.target as Element | null)?.closest?.(TARGETS);
		if (!el || (el as HTMLButtonElement).disabled) return;
		// A switch is turning on if it was off before this click.
		playTap(sounds, soundVolume, el.getAttribute("role") === "switch" && el.getAttribute("aria-checked") === "false");
	};
	document.addEventListener("click", onClick, true);
	return () => document.removeEventListener("click", onClick, true);
}

/** A three-note chime for the timer. Plays whatever the interface sound setting is. */
export function playChime(volume = 0.6) {
	const a = audio();
	[0, 0.22, 0.44].forEach((at, i) => {
		const t = a.currentTime + at;
		const o = a.createOscillator();
		const g = a.createGain();
		o.type = "sine";
		o.frequency.value = [880, 1108.73, 1318.51][i];
		g.gain.setValueAtTime(0.0001, t);
		g.gain.exponentialRampToValueAtTime(0.25 * volume, t + 0.01);
		g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
		o.connect(g).connect(a.destination);
		o.start(t);
		o.stop(t + 1);
	});
}

// Device capability detection, used to recommend a graphics preset.
import type { GraphicsPreset } from "../state/store";

let gl: boolean | null = null;
export function webglSupported() {
	if (gl !== null) return gl;
	try {
		const c = document.createElement("canvas");
		gl = !!(c.getContext("webgl2") || c.getContext("webgl"));
	} catch {
		gl = false;
	}
	return gl;
}

let soft: boolean | null = null;
/** True when WebGL runs on the CPU (no usable GPU): ray-traced scenes would freeze the page there. */
export function softwareGL() {
	if (soft !== null) return soft;
	try {
		const c = document.createElement("canvas");
		const fast = c.getContext("webgl2", { failIfMajorPerformanceCaveat: true }) || c.getContext("webgl", { failIfMajorPerformanceCaveat: true });
		const g = (fast || c.getContext("webgl2") || c.getContext("webgl")) as WebGLRenderingContext | null;
		const info = g?.getExtension("WEBGL_debug_renderer_info");
		const name = info ? String(g!.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
		soft = !!g && (!fast || /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name));
		g?.getExtension("WEBGL_lose_context")?.loseContext();
	} catch {
		soft = false;
	}
	return soft;
}

export function deviceProfile() {
	const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
	const cores = nav.hardwareConcurrency || 4;
	const memory = nav.deviceMemory || 4;
	const touch = matchMedia("(pointer: coarse)").matches;
	const saveData = !!nav.connection?.saveData;
	const small = Math.min(screen.width, screen.height) < 700;
	let recommended: Exclude<GraphicsPreset, "custom"> = "balanced";
	if (!webglSupported() || softwareGL() || saveData || cores <= 2 || memory <= 2) recommended = "performance";
	else if (touch || small || cores <= 4 || memory <= 4) recommended = "balanced";
	else if (cores >= 8 && memory >= 8) recommended = "quality";
	return { cores, memory, touch, saveData, webgl: webglSupported(), recommended };
}

/** Devices that struggle with blur, video and WebGL: no usable GPU, data saver, or very few cores or little memory. */
/** Data saver is on: by the setting, or on "auto" when the browser asks to save data. */
export function dataSaverOn() {
	return document.documentElement.dataset.saver === "true";
}

export function lowEndDevice() {
	const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
	const cores = nav.hardwareConcurrency || 4;
	const memory = nav.deviceMemory ?? 8;
	return !!nav.connection?.saveData || !webglSupported() || softwareGL() || cores <= 2 || memory <= 2 || (cores <= 4 && memory <= 4);
}

export const prefersReducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

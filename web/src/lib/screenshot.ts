// Page screenshots. A proxied page is drawn by the browser inside a frame, and a web page can't
// read another frame's pixels, so this asks the browser to capture this tab (it shows its own
// permission prompt every time), takes one frame of that capture, crops it to the page area and
// stops capturing at once. Desktop Chrome and Edge support capturing the current tab; most phone
// browsers don't, and the caller says so.

export function canScreenshot() {
	return typeof navigator.mediaDevices?.getDisplayMedia === "function";
}

/** Captures the browser tab and returns the area of `el` as a PNG. `cropped` is false when the user shared something other than a tab, in which case the whole capture is returned. */
export async function captureElement(el: Element): Promise<{ blob: Blob; cropped: boolean }> {
	const stream = await navigator.mediaDevices.getDisplayMedia({
		video: { displaySurface: "browser" },
		audio: false,
		// Chrome: offer this tab first and don't ask which one.
		preferCurrentTab: true,
		selfBrowserSurface: "include",
	} as DisplayMediaStreamOptions);
	const track = stream.getVideoTracks()[0];
	// Notices floating over the page would end up in the picture.
	document.documentElement.dataset.capturing = "";
	try {
		const video = document.createElement("video");
		video.muted = true;
		video.srcObject = stream;
		await video.play();
		// The first frames can still show the browser's permission prompt fading out.
		await new Promise((r) => setTimeout(r, 350));
		const surface = (track.getSettings() as { displaySurface?: string }).displaySurface;
		const cropped = surface === "browser";
		const scale = video.videoWidth / innerWidth;
		const r = el.getBoundingClientRect();
		const [sx, sy, sw, sh] = cropped ? [r.left * scale, r.top * scale, r.width * scale, r.height * scale] : [0, 0, video.videoWidth, video.videoHeight];
		const canvas = document.createElement("canvas");
		canvas.width = Math.round(sw);
		canvas.height = Math.round(sh);
		canvas.getContext("2d")!.drawImage(video, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
		const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/png"));
		if (!blob) throw new Error("The browser couldn't make an image from the capture.");
		return { blob, cropped };
	} finally {
		delete document.documentElement.dataset.capturing;
		for (const t of stream.getTracks()) t.stop();
	}
}

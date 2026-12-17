// A wallpaper video that loops without a seam: two copies of the video take turns, and the next one
// fades in over the last FADE seconds of the current one. Paused while you browse or the page is
// hidden; with reduced motion (or "still") it holds a single frame.
import { useEffect, useRef, useState } from "react";
import type { Wallpaper } from "../lib/wallpapers";
import type { WallpaperSettings } from "../state/store";

const FADE = 1.4;

/** Crop and framing shared by video and image wallpapers: position, zoom, and the blur's edge cover. */
function frame(fx: WallpaperSettings) {
	const zoom = (fx.zoom || 1) * (fx.blur ? 1.04 : 1);
	const at = `${fx.posX}% ${fx.posY ?? 50}%`;
	return { objectFit: fx.fit, objectPosition: at, transform: zoom !== 1 ? `scale(${zoom})` : undefined, transformOrigin: at } as const;
}

/** The first encoding this browser says it can play. "maybe" can still fail to decode (HEVC in MP4), which onFail covers. */
function pickSource(wp: Wallpaper) {
	if (!wp.sources?.length) return wp.url;
	const probe = document.createElement("video");
	return (wp.sources.find((s) => probe.canPlayType(s.type)) ?? wp.sources[wp.sources.length - 1]).url;
}

export function VideoWallpaper({ wp, fx, paused, still, onFail }: { wp: Wallpaper; fx: WallpaperSettings; paused: boolean; still: boolean; onFail: () => void }) {
	const src = useState(() => pickSource(wp))[0];
	const a = useRef<HTMLVideoElement>(null);
	const b = useRef<HTMLVideoElement>(null);
	const [front, setFront] = useState(0);
	const [ready, setReady] = useState(false);
	const style = frame(fx);
	// The part of the video that loops; trimEnd 0 means "to the end".
	const start = fx.trimStart || 0;
	const endOf = (v: HTMLVideoElement) => (fx.trimEnd && fx.trimEnd < v.duration ? fx.trimEnd : v.duration);

	useEffect(() => {
		const vids = [a.current!, b.current!];
		for (const v of vids) v.playbackRate = fx.speed;
	}, [fx.speed]);

	useEffect(() => {
		const vids = [a.current!, b.current!];
		const cur = vids[front];
		if (paused || still) {
			for (const v of vids) v.pause();
			// Reduced motion: a frame a little way in, where the scene has settled.
			if (still && cur.readyState >= 1 && cur.currentTime < start + 0.5) cur.currentTime = start + Math.min(2, ((endOf(cur) || 4) - start) / 2);
			return;
		}
		if (cur.currentTime < start) cur.currentTime = start;
		cur.play().catch(() => {});
		const tick = () => {
			if (!cur.duration || endOf(cur) - cur.currentTime > FADE) return;
			const next = vids[1 - front];
			if (!next.paused) return;
			next.currentTime = start;
			next.play().catch(() => {});
			setFront(1 - front);
		};
		cur.addEventListener("timeupdate", tick);
		return () => cur.removeEventListener("timeupdate", tick);
	}, [front, paused, still, start, fx.trimEnd]); // eslint-disable-line react-hooks/exhaustive-deps

	// The copy that just faded out stops once it is fully hidden.
	useEffect(() => {
		const back = [a.current!, b.current!][1 - front];
		const t = setTimeout(() => back.pause(), FADE * 1000 + 200);
		return () => clearTimeout(t);
	}, [front]);

	const video = (i: number) => (
		<video
			ref={i === 0 ? a : b}
			// Holding a still frame needs only one copy, and only enough of the file to show a frame.
			src={still && i === 1 ? undefined : src}
			poster={i === 0 ? wp.poster : undefined}
			onError={i === 0 ? onFail : undefined}
			muted
			playsInline
			preload={still ? "metadata" : "auto"}
			disablePictureInPicture
			disableRemotePlayback
			onLoadedMetadata={(e) => {
				if (start) e.currentTarget.currentTime = start;
			}}
			onLoadedData={i === 0 ? () => setReady(true) : undefined}
			className="absolute inset-0 h-full w-full"
			style={{ ...style, opacity: front === i ? 1 : 0, transition: `opacity ${FADE}s linear` }}
		/>
	);
	return (
		<div className="absolute inset-0 overflow-hidden bg-void" style={{ filter: `blur(${fx.blur}px) brightness(${fx.brightness})`, opacity: ready ? 1 : 0, transition: "opacity 1.2s ease" }}>
			{video(0)}
			{video(1)}
		</div>
	);
}

export function ImageWallpaper({ wp, fx }: { wp: Wallpaper; fx: WallpaperSettings }) {
	const [ready, setReady] = useState(false);
	return (
		<img
			src={wp.url}
			alt=""
			decoding="async"
			onLoad={() => setReady(true)}
			className="absolute inset-0 h-full w-full"
			style={{ ...frame(fx), filter: `blur(${fx.blur}px) brightness(${fx.brightness})`, opacity: ready ? 1 : 0, transition: "opacity 1.2s ease" }}
		/>
	);
}

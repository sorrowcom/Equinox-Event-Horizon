// Home widgets: a column of glass cards on the right of the home page. Drag a card by its handle to
// reorder it (or use the arrows), add and remove cards, and close the column to give the wallpaper
// back. Clock, weather, notes, to-do, timer, calendar and music.
import { AnimatePresence, Reorder, motion, useDragControls } from "motion/react";
import { dataSaverOn } from "../lib/perf";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { GripVertical, ChevronUp, ChevronDown, X, Plus, Trash2, Play, Pause, RotateCcw, ChevronLeft, ChevronRight, Volume2, VolumeX, FolderOpen, SkipForward, MapPin, RefreshCw } from "lucide-react";
import { useWidgets, WIDGET_NAMES, ALL_WIDGETS, type WidgetKind, type Todo, type CalEvent } from "./widgetState";
import { useStore } from "../state/store";
import { getFrame } from "../browser/frames";
import { HOME, hostOf } from "../lib/url";
import { toast } from "../components/ui/toast";
import { spring } from "../lib/motion";

const uid = () => Math.random().toString(36).slice(2, 10);
const field = "h-8 min-w-0 rounded-[var(--radius-sm)] bg-umbra-2/80 px-2.5 text-[length:calc(12.5px*var(--text,1))] text-corona outline-none hairline placeholder:text-mute focus:bg-penumbra";
const iconBtn = "grid size-7 shrink-0 place-items-center rounded-[var(--radius-sm)] text-mute transition-colors hover:bg-umbra-2 hover:text-corona disabled:opacity-30";
const small = "flex h-7 items-center gap-1.5 rounded-[var(--radius-sm)] px-2 text-[length:calc(12px*var(--text,1))] text-silver hairline transition-colors hover:bg-umbra-2 hover:text-corona disabled:opacity-40";

/** Re-renders every `ms`, aligned to the clock, for time displays. */
function useNow(ms: number) {
	const [now, setNow] = useState(() => Date.now());
	useEffect(() => {
		let t = setTimeout(function tick() {
			setNow(Date.now());
			t = setTimeout(tick, ms - (Date.now() % ms));
		}, ms - (Date.now() % ms));
		return () => clearTimeout(t);
	}, [ms]);
	return now;
}

/* ---------------- Clock ---------------- */

function ClockWidget() {
	const zone = useWidgets((s) => s.zone);
	const set = useWidgets((s) => s.set);
	const now = new Date(useNow(1000));
	const zones = useMemo(() => (Intl as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.("timeZone") ?? [], []);
	const city = (z: string) => z.split("/").pop()!.replace(/_/g, " ");
	return (
		<div>
			<p className="font-mono text-[length:calc(34px*var(--text,1))] leading-none tracking-[-0.02em] text-corona tabular-nums">{now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" })}</p>
			<p className="mt-1.5 text-[length:calc(12.5px*var(--text,1))] text-silver">{now.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
			<div className="mt-3 flex items-center gap-2 border-t border-line pt-3">
				{zone ? (
					<>
						<span className="min-w-0 flex-1 truncate text-[length:calc(12.5px*var(--text,1))] text-silver">{city(zone)}</span>
						<span className="font-mono text-[length:calc(13px*var(--text,1))] text-corona tabular-nums">{now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit", timeZone: zone })}</span>
						<button onClick={() => set({ zone: "" })} aria-label={`Remove ${city(zone)}`} className={iconBtn}>
							<X size={12} />
						</button>
					</>
				) : (
					<select value="" onChange={(e) => set({ zone: e.target.value })} aria-label="Add a second time zone" className={`${field} w-full`}>
						<option value="">Add a second time zone…</option>
						{zones.map((z) => (
							<option key={z} value={z}>
								{z.replace(/_/g, " ")}
							</option>
						))}
					</select>
				)}
			</div>
		</div>
	);
}

/* ---------------- Weather ---------------- */

type Weather = { place: string; current: { temp: number | null; code: number | null; wind: number | null; day: boolean }; daily: { date: string; code: number | null; max: number | null; min: number | null }[] };

// WMO weather codes, as Open-Meteo reports them.
function describe(code: number | null) {
	if (code === null) return "Unknown";
	if (code === 0) return "Clear";
	if (code <= 2) return "Partly cloudy";
	if (code === 3) return "Overcast";
	if (code <= 48) return "Fog";
	if (code <= 57) return "Drizzle";
	if (code <= 67) return "Rain";
	if (code <= 77) return "Snow";
	if (code <= 82) return "Showers";
	if (code <= 86) return "Snow showers";
	return "Thunderstorm";
}

function WeatherWidget() {
	const place = useWidgets((s) => s.place);
	const unit = useWidgets((s) => s.unit);
	const set = useWidgets((s) => s.set);
	const [data, setData] = useState<Weather | null>(null);
	const [error, setError] = useState("");
	const [loading, setLoading] = useState(false);
	const [draft, setDraft] = useState("");
	const load = async (p = place) => {
		if (!p) return;
		setLoading(true);
		setError("");
		try {
			const r = await fetch(`/api/weather?place=${encodeURIComponent(p)}`);
			const d = await r.json();
			if (!r.ok) throw new Error(d.error || `The server answered ${r.status}.`);
			setData(d);
			set({ place: p });
		} catch (e) {
			setError((e as Error).message || "Couldn't load the weather. Check your connection and try again.");
		} finally {
			setLoading(false);
		}
	};
	useEffect(() => {
		void load();
		const t = setInterval(() => document.visibilityState === "visible" && !dataSaverOn() && void load(), 30 * 60_000);
		return () => clearInterval(t);
	}, [place]); // eslint-disable-line react-hooks/exhaustive-deps
	const deg = (c: number | null) => (c === null ? "–" : `${Math.round(unit === "f" ? (c * 9) / 5 + 32 : c)}°`);
	if (!place)
		return (
			<form
				onSubmit={(e) => {
					e.preventDefault();
					void load(draft.trim());
				}}
				className="flex flex-col gap-2"
			>
				<label className="text-[length:calc(12.5px*var(--text,1))] text-silver" htmlFor="wx-place">
					Which town or city?
				</label>
				<div className="flex gap-2">
					<input id="wx-place" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Lisbon" className={`${field} flex-1`} />
					<button type="submit" disabled={!draft.trim() || loading} className={small}>
						<MapPin size={12} /> {loading ? "Finding…" : "Show"}
					</button>
				</div>
				{error && <p className="text-[length:calc(12px*var(--text,1))] text-danger">{error}</p>}
				<p className="text-[length:calc(11.5px*var(--text,1))] text-mute">Forecasts come from Open-Meteo through this Shirasaya server. Shirasaya never asks for your location.</p>
			</form>
		);
	return (
		<div>
			{data ? (
				<>
					<div className="flex items-end justify-between gap-3">
						<p className="font-mono text-[length:calc(38px*var(--text,1))] leading-none text-corona">{deg(data.current.temp)}</p>
						<div className="min-w-0 text-right">
							<p className="text-[length:calc(13px*var(--text,1))] text-corona">{describe(data.current.code)}</p>
							<p className="truncate text-[length:calc(11.5px*var(--text,1))] text-mute">{data.place}</p>
						</div>
					</div>
					<ul className="mt-3 grid grid-cols-4 gap-1 border-t border-line pt-3 text-center">
						{data.daily.map((d, i) => (
							<li key={d.date} className="flex flex-col gap-0.5">
								<span className="text-[length:calc(11px*var(--text,1))] text-mute">{i === 0 ? "Today" : new Date(`${d.date}T12:00`).toLocaleDateString([], { weekday: "short" })}</span>
								<span className="text-[length:calc(12.5px*var(--text,1))] text-corona">{deg(d.max)}</span>
								<span className="text-[length:calc(11.5px*var(--text,1))] text-mute">{deg(d.min)}</span>
							</li>
						))}
					</ul>
				</>
			) : (
				<p className="text-[length:calc(12.5px*var(--text,1))] text-mute">{error || "Loading the weather…"}</p>
			)}
			<div className="mt-3 flex items-center gap-1.5">
				<button onClick={() => set({ unit: unit === "c" ? "f" : "c" })} className={small} aria-label={`Show ${unit === "c" ? "Fahrenheit" : "Celsius"}`}>
					°{unit === "c" ? "C" : "F"}
				</button>
				<button onClick={() => void load()} disabled={loading} className={small}>
					<RefreshCw size={12} className={loading ? "animate-spin" : ""} /> Refresh
				</button>
				<button onClick={() => (set({ place: "" }), setData(null), setDraft(""))} className={`${small} ml-auto`}>
					Change place
				</button>
			</div>
		</div>
	);
}

/* ---------------- Notes ---------------- */

function NotesWidget() {
	const notes = useWidgets((s) => s.notes);
	const set = useWidgets((s) => s.set);
	return (
		<div>
			<textarea value={notes} onChange={(e) => set({ notes: e.target.value.slice(0, 20_000) })} rows={6} placeholder="Write anything. It saves as you type and stays in this browser." aria-label="Notes" className="w-full resize-y rounded-[var(--radius-sm)] bg-umbra-2/60 p-2.5 text-[length:calc(13px*var(--text,1))] leading-relaxed text-corona outline-none hairline placeholder:text-mute focus:bg-penumbra" />
			<p className="mt-1 text-right text-[length:calc(11px*var(--text,1))] text-mute">{notes.length ? `${notes.trim().split(/\s+/).filter(Boolean).length} words` : "Saved in this browser"}</p>
		</div>
	);
}

/* ---------------- To-do ---------------- */

function TodoWidget() {
	const todos = useWidgets((s) => s.todos);
	const set = useWidgets((s) => s.set);
	const [draft, setDraft] = useState("");
	const put = (t: Todo[]) => set({ todos: t });
	const remove = (t: Todo) => {
		const before = useWidgets.getState().todos;
		put(before.filter((x) => x.id !== t.id));
		toast(`Deleted "${t.text.slice(0, 40)}"`, { action: { label: "Undo", run: () => put(before) } });
	};
	const done = todos.filter((t) => t.done).length;
	return (
		<div>
			<form
				onSubmit={(e) => {
					e.preventDefault();
					const text = draft.trim().slice(0, 200);
					if (!text) return;
					put([...todos, { id: uid(), text, done: false }]);
					setDraft("");
				}}
				className="flex gap-2"
			>
				<input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Add a task" aria-label="New task" className={`${field} flex-1`} />
				<button type="submit" disabled={!draft.trim()} aria-label="Add task" className={iconBtn}>
					<Plus size={14} />
				</button>
			</form>
			{todos.length ? (
				<ul className="mt-2 flex flex-col">
					{todos.map((t) => (
						<li key={t.id} className="group flex items-center gap-2 rounded-[var(--radius-sm)] px-1 py-1 hover:bg-umbra-2/60">
							<input type="checkbox" checked={t.done} onChange={() => put(todos.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)))} aria-label={t.text} className="size-3.5 shrink-0 accent-[var(--color-corona)]" />
							<span className={`min-w-0 flex-1 break-words text-[length:calc(13px*var(--text,1))] ${t.done ? "text-mute line-through" : "text-corona"}`}>{t.text}</span>
							<button onClick={() => remove(t)} aria-label={`Delete ${t.text}`} className={`${iconBtn} opacity-0 group-hover:opacity-100 focus:opacity-100`}>
								<Trash2 size={12} />
							</button>
						</li>
					))}
				</ul>
			) : (
				<p className="mt-3 text-[length:calc(12px*var(--text,1))] text-mute">Nothing to do. Add a task above.</p>
			)}
			{done > 0 && (
				<button
					onClick={() => {
						const before = todos;
						put(todos.filter((t) => !t.done));
						toast(`Cleared ${done} finished task${done === 1 ? "" : "s"}`, { action: { label: "Undo", run: () => put(before) } });
					}}
					className={`${small} mt-2`}
				>
					Clear {done} finished
				</button>
			)}
		</div>
	);
}

/* ---------------- Timer ---------------- */

const fmt = (ms: number) => {
	const s = Math.max(0, Math.ceil(ms / 1000));
	const h = Math.floor(s / 3600);
	const m = Math.floor((s % 3600) / 60);
	return `${h ? `${h}:` : ""}${String(m).padStart(h ? 2 : 1, "0")}:${String(s % 60).padStart(2, "0")}`;
};

function TimerWidget() {
	const timer = useWidgets((s) => s.timer);
	const set = useWidgets((s) => s.set);
	const now = useNow(250);
	const running = timer.endsAt !== null;
	const left = running ? timer.endsAt! - now : (timer.pausedLeft ?? timer.length);
	const put = (p: Partial<typeof timer>) => set({ timer: { ...timer, ...p } });
	const start = () => put({ endsAt: Date.now() + left, pausedLeft: null });
	const pause = () => put({ endsAt: null, pausedLeft: Math.max(0, timer.endsAt! - Date.now()) });
	const reset = () => put({ endsAt: null, pausedLeft: null });
	const setLength = (min: number) => put({ length: Math.round(min * 60_000), endsAt: null, pausedLeft: null });
	const pct = 1 - left / timer.length;
	return (
		<div>
			<div className="relative">
				<p className="font-mono text-[length:calc(34px*var(--text,1))] leading-none text-corona tabular-nums" aria-live="off">
					{fmt(left)}
				</p>
				<div className="mt-3 h-1 overflow-hidden rounded-full bg-penumbra">
					<div className="h-full rounded-full bg-corona transition-[width] duration-200" style={{ width: `${Math.max(0, Math.min(1, pct)) * 100}%` }} />
				</div>
			</div>
			<div className="mt-3 flex items-center gap-1.5">
				{running ? (
					<button onClick={pause} className={small}>
						<Pause size={12} /> Pause
					</button>
				) : (
					<button onClick={start} disabled={left <= 0} className={small}>
						<Play size={12} /> {timer.pausedLeft !== null ? "Resume" : "Start"}
					</button>
				)}
				<button onClick={reset} disabled={!running && timer.pausedLeft === null} className={small}>
					<RotateCcw size={12} /> Reset
				</button>
			</div>
			{!running && timer.pausedLeft === null && (
				<div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-line pt-3">
					{[1, 5, 10, 25, 45].map((m) => (
						<button key={m} onClick={() => setLength(m)} aria-pressed={timer.length === m * 60_000} className={`${small} ${timer.length === m * 60_000 ? "bg-penumbra text-corona" : ""}`}>
							{m} min
						</button>
					))}
					<label className="flex items-center gap-1.5 text-[length:calc(12px*var(--text,1))] text-mute">
						<input type="number" min={1} max={600} defaultValue={Math.round(timer.length / 60_000)} onChange={(e) => Number(e.target.value) > 0 && setLength(Math.min(600, Number(e.target.value)))} aria-label="Minutes" className={`${field} w-16`} />
						min
					</label>
					<input value={timer.label} onChange={(e) => put({ label: e.target.value.slice(0, 40) })} placeholder="Label (optional)" aria-label="Timer label" className={`${field} mt-1 w-full`} />
				</div>
			)}
			<p className="mt-2 text-[length:calc(11px*var(--text,1))] text-mute">Rings in Shirasaya even while you browse, as long as it's open.</p>
		</div>
	);
}

/* ---------------- Calendar ---------------- */

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function CalendarWidget() {
	const events = useWidgets((s) => s.events);
	const set = useWidgets((s) => s.set);
	const today = iso(new Date(useNow(60_000)));
	const [month, setMonth] = useState(() => {
		const d = new Date();
		return new Date(d.getFullYear(), d.getMonth(), 1);
	});
	const [day, setDay] = useState(today);
	const [text, setText] = useState("");
	const [time, setTime] = useState("");
	const first = (month.getDay() + 6) % 7; // weeks start on Monday
	const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
	const has = new Set(events.map((e) => e.date));
	const dayEvents = events.filter((e) => e.date === day).sort((a, b) => a.time.localeCompare(b.time));
	const weekdays = useMemo(() => [...Array(7)].map((_, i) => new Date(2024, 0, 1 + i).toLocaleDateString([], { weekday: "narrow" })), []);
	const remove = (ev: CalEvent) => {
		const before = useWidgets.getState().events;
		set({ events: before.filter((x) => x.id !== ev.id) });
		toast(`Deleted "${ev.text.slice(0, 40)}"`, { action: { label: "Undo", run: () => set({ events: before }) } });
	};
	return (
		<div>
			<div className="flex items-center justify-between">
				<button onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} aria-label="Previous month" className={iconBtn}>
					<ChevronLeft size={14} />
				</button>
				<p className="text-[length:calc(13px*var(--text,1))] font-medium text-corona">{month.toLocaleDateString([], { month: "long", year: "numeric" })}</p>
				<button onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} aria-label="Next month" className={iconBtn}>
					<ChevronRight size={14} />
				</button>
			</div>
			<div className="mt-2 grid grid-cols-7 gap-0.5 text-center" role="grid" aria-label="Days">
				{weekdays.map((w, i) => (
					<span key={i} className="pb-1 text-[length:calc(10.5px*var(--text,1))] text-mute">
						{w}
					</span>
				))}
				{[...Array(first)].map((_, i) => (
					<span key={`b${i}`} />
				))}
				{[...Array(days)].map((_, i) => {
					const d = iso(new Date(month.getFullYear(), month.getMonth(), i + 1));
					return (
						<button key={d} onClick={() => setDay(d)} aria-pressed={day === d} aria-label={`${new Date(`${d}T12:00`).toLocaleDateString([], { day: "numeric", month: "long" })}${has.has(d) ? ", has events" : ""}`} className={`relative grid h-7 place-items-center rounded-[var(--radius-xs)] text-[length:calc(12px*var(--text,1))] tabular-nums transition-colors ${day === d ? "bg-corona text-void" : d === today ? "text-corona hairline" : "text-silver hover:bg-umbra-2"}`}>
							{i + 1}
							{has.has(d) && <span className={`absolute bottom-0.5 size-1 rounded-full ${day === d ? "bg-void" : "bg-corona"}`} />}
						</button>
					);
				})}
			</div>
			<div className="mt-3 border-t border-line pt-3">
				<p className="text-[length:calc(12px*var(--text,1))] text-mute">{new Date(`${day}T12:00`).toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" })}</p>
				<ul className="mt-1 flex flex-col">
					{dayEvents.map((ev) => (
						<li key={ev.id} className="group flex items-center gap-2 py-0.5 text-[length:calc(12.5px*var(--text,1))]">
							<span className="w-11 shrink-0 font-mono text-[length:calc(11.5px*var(--text,1))] text-mute">{ev.time || "All day"}</span>
							<span className="min-w-0 flex-1 truncate text-corona">{ev.text}</span>
							<button onClick={() => remove(ev)} aria-label={`Delete ${ev.text}`} className={`${iconBtn} opacity-0 group-hover:opacity-100 focus:opacity-100`}>
								<Trash2 size={12} />
							</button>
						</li>
					))}
				</ul>
				<form
					onSubmit={(e) => {
						e.preventDefault();
						if (!text.trim()) return;
						set({ events: [...events, { id: uid(), date: day, time, text: text.trim().slice(0, 120) }].slice(-500) });
						setText("");
						setTime("");
					}}
					className="mt-2 flex gap-1.5"
				>
					<input type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-label="Event time (optional)" className={`${field} w-[92px]`} />
					<input value={text} onChange={(e) => setText(e.target.value)} placeholder="Add an event" aria-label="New event" className={`${field} flex-1`} />
					<button type="submit" disabled={!text.trim()} aria-label="Add event" className={iconBtn}>
						<Plus size={14} />
					</button>
				</form>
			</div>
		</div>
	);
}

/* ---------------- Music ---------------- */

// Your own audio files play in one player that keeps going while you browse. Files are read from
// your device and kept only until Shirasaya is closed.
const player = typeof Audio === "function" ? new Audio() : null;
let playlist: { name: string; url: string }[] = [];
let current = -1;

function playIndex(i: number) {
	if (!player || !playlist[i]) return;
	current = i;
	player.src = playlist[i].url;
	void player.play();
}
player?.addEventListener("ended", () => playIndex((current + 1) % playlist.length));

/** Media in open tabs: proxied pages share Shirasaya's origin, so their audio and video elements can be paused and played from here. */
function useTabMedia() {
	const tabs = useStore((s) => s.tabs);
	const [, tick] = useState(0);
	useEffect(() => {
		const t = setInterval(() => tick((n) => n + 1), 1500);
		return () => clearInterval(t);
	}, []);
	return tabs
		.filter((t) => t.url !== HOME)
		.map((t) => {
			let media: HTMLMediaElement | null = null;
			try {
				const all = [...(getFrame(t.id)?.el.contentDocument?.querySelectorAll<HTMLMediaElement>("audio, video") ?? [])].filter((m) => m.readyState > 0 && m.duration > 0);
				media = all.find((m) => !m.paused) ?? all[0] ?? null;
			} catch {
				media = null;
			}
			return { tab: t, media };
		})
		.filter((x): x is { tab: (typeof tabs)[number]; media: HTMLMediaElement } => !!x.media);
}

function MusicWidget() {
	const media = useTabMedia();
	const activate = useStore((s) => s.activate);
	const [, rerender] = useState(0);
	const input = useRef<HTMLInputElement>(null);
	useEffect(() => {
		if (!player) return;
		const r = () => rerender((n) => n + 1);
		const evs = ["play", "pause", "ended", "loadedmetadata"];
		for (const e of evs) player.addEventListener(e, r);
		return () => evs.forEach((e) => player.removeEventListener(e, r));
	}, []);
	return (
		<div className="flex flex-col gap-3">
			<section>
				<h4 className="text-[length:calc(12px*var(--text,1))] text-mute">Playing in your tabs</h4>
				{media.length ? (
					<ul className="mt-1.5 flex flex-col gap-1">
						{media.map(({ tab, media: m }) => (
							<li key={tab.id} className="flex items-center gap-2">
								<button onClick={() => (m.paused ? void m.play().catch(() => toast("The site didn't allow playing from outside. Open the tab and press play there.", { kind: "error" })) : m.pause(), rerender((n) => n + 1))} aria-label={m.paused ? `Play ${tab.title}` : `Pause ${tab.title}`} className={iconBtn}>
									{m.paused ? <Play size={13} /> : <Pause size={13} />}
								</button>
								<button onClick={() => (m.muted = !m.muted, rerender((n) => n + 1))} aria-label={m.muted ? `Unmute ${tab.title}` : `Mute ${tab.title}`} className={iconBtn}>
									{m.muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
								</button>
								<button onClick={() => activate(tab.id)} className="min-w-0 flex-1 truncate text-left text-[length:calc(12.5px*var(--text,1))] text-corona hover:underline" title="Go to this tab">
									{tab.title || hostOf(tab.url)}
								</button>
							</li>
						))}
					</ul>
				) : (
					<p className="mt-1 text-[length:calc(12px*var(--text,1))] leading-relaxed text-mute">Nothing is playing in your tabs. Start music on a site and it shows here. Some players ignore outside controls; open their tab if so.</p>
				)}
			</section>
			<section className="border-t border-line pt-3">
				<h4 className="text-[length:calc(12px*var(--text,1))] text-mute">Your files</h4>
				{player && playlist.length > 0 && (
					<div className="mt-1.5 flex items-center gap-2">
						<button onClick={() => (player.paused ? void player.play() : player.pause())} aria-label={player.paused ? "Play" : "Pause"} className={iconBtn}>
							{player.paused ? <Play size={13} /> : <Pause size={13} />}
						</button>
						<button onClick={() => playIndex((current + 1) % playlist.length)} aria-label="Next file" className={iconBtn}>
							<SkipForward size={13} />
						</button>
						<span className="min-w-0 flex-1 truncate text-[length:calc(12.5px*var(--text,1))] text-corona">{playlist[current]?.name ?? "Ready"}</span>
						<span className="text-[length:calc(11px*var(--text,1))] text-mute">
							{current + 1}/{playlist.length}
						</span>
					</div>
				)}
				<button onClick={() => input.current?.click()} className={`${small} mt-2`}>
					<FolderOpen size={12} /> {playlist.length ? "Add more files" : "Play files from this device"}
				</button>
				<input
					ref={input}
					type="file"
					accept="audio/*"
					multiple
					hidden
					onChange={(e) => {
						const files = [...(e.target.files ?? [])];
						e.target.value = "";
						if (!files.length) return;
						const start = playlist.length;
						playlist = [...playlist, ...files.map((f) => ({ name: f.name.replace(/\.[^.]+$/, ""), url: URL.createObjectURL(f) }))];
						if (current < 0 || player?.paused) playIndex(start);
						rerender((n) => n + 1);
					}}
				/>
				<p className="mt-1.5 text-[length:calc(11px*var(--text,1))] text-mute">Files play from your device and aren't uploaded. The list clears when you close Shirasaya.</p>
			</section>
		</div>
	);
}

const BODIES: Record<WidgetKind, () => ReactNode> = { clock: ClockWidget, weather: WeatherWidget, notes: NotesWidget, todo: TodoWidget, timer: TimerWidget, calendar: CalendarWidget, music: MusicWidget };

function Card({ kind, first, last }: { kind: WidgetKind; first: boolean; last: boolean }) {
	const controls = useDragControls();
	const move = useWidgets((s) => s.move);
	const order = useWidgets((s) => s.order);
	const set = useWidgets((s) => s.set);
	const Body = BODIES[kind];
	const name = WIDGET_NAMES[kind];
	return (
		<Reorder.Item value={kind} dragListener={false} dragControls={controls} layout="position" transition={spring.snappy} className="list-none" aria-label={`${name} widget`}>
			<section className="lg lg-dense group/card rounded-[var(--radius-lg)] border border-line p-3.5">
				<header className="-mt-1 mb-2 flex items-center gap-1">
					<button onPointerDown={(e) => controls.start(e)} aria-label={`Drag to move ${name}`} title="Drag to move" className={`${iconBtn} cursor-grab touch-none active:cursor-grabbing`}>
						<GripVertical size={13} />
					</button>
					<h3 className="mr-auto text-[length:calc(12px*var(--text,1))] font-medium text-silver">{name}</h3>
					<div className="flex opacity-0 transition-opacity focus-within:opacity-100 group-hover/card:opacity-100 [@media(hover:none)]:opacity-100">
						<button onClick={() => move(kind, -1)} disabled={first} aria-label={`Move ${name} up`} className={iconBtn}>
							<ChevronUp size={13} />
						</button>
						<button onClick={() => move(kind, 1)} disabled={last} aria-label={`Move ${name} down`} className={iconBtn}>
							<ChevronDown size={13} />
						</button>
						<button
							onClick={() => {
								set({ order: order.filter((k) => k !== kind) });
								toast(`Removed the ${name} widget. Its data is kept.`, { action: { label: "Undo", run: () => set({ order }) } });
							}}
							aria-label={`Remove ${name}`}
							className={iconBtn}
						>
							<X size={13} />
						</button>
					</div>
				</header>
				<Body />
			</section>
		</Reorder.Item>
	);
}

export function WidgetBoard({ visible }: { visible: boolean }) {
	const open = useWidgets((s) => s.open);
	const order = useWidgets((s) => s.order);
	const set = useWidgets((s) => s.set);
	const [adding, setAdding] = useState(false);
	const missing = ALL_WIDGETS.filter((k) => !order.includes(k));
	return (
		<AnimatePresence>
			{open && visible && (
				<motion.aside
					key="widgets"
					aria-label="Widgets"
					initial={{ x: 32, opacity: 0 }}
					animate={{ x: 0, opacity: 1 }}
					exit={{ x: 32, opacity: 0 }}
					transition={spring.soft}
					className="fixed bottom-[60px] right-3 top-[60px] z-30 w-[min(320px,calc(100vw-24px))] overflow-y-auto overscroll-contain [scrollbar-width:thin]"
				>
					<Reorder.Group axis="y" values={order} onReorder={(o) => set({ order: o })} className="flex flex-col gap-3 pb-2">
						{order.map((k, i) => (
							<Card key={k} kind={k} first={i === 0} last={i === order.length - 1} />
						))}
					</Reorder.Group>
					{missing.length > 0 &&
						(adding ? (
							<div className="lg lg-dense flex flex-wrap gap-1.5 rounded-[var(--radius-lg)] border border-line p-3">
								{missing.map((k) => (
									<button key={k} onClick={() => (set({ order: [...order, k] }), setAdding(false))} className={small}>
										<Plus size={12} /> {WIDGET_NAMES[k]}
									</button>
								))}
								<button onClick={() => setAdding(false)} className={`${small} ml-auto`}>
									Cancel
								</button>
							</div>
						) : (
							<button onClick={() => setAdding(true)} className="lg lg-dense flex h-10 w-full items-center justify-center gap-1.5 rounded-[var(--radius-lg)] border border-dashed border-line text-[length:calc(12.5px*var(--text,1))] text-silver hover:text-corona">
								<Plus size={13} /> Add a widget
							</button>
						))}
					{!order.length && <p className="lg lg-dense mt-3 rounded-[var(--radius-lg)] p-3 text-[length:calc(12.5px*var(--text,1))] text-mute">No widgets. Add one above, or close this column with the Widgets button.</p>}
				</motion.aside>
			)}
		</AnimatePresence>
	);
}


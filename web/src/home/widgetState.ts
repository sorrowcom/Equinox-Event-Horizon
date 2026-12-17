// Home widgets' data, kept in its own store (and its own localStorage key) so typing a note doesn't
// touch settings. Everything stays in this browser.
import { useEffect } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { toast } from "../components/ui/toast";
import { playChime } from "../lib/sounds";
import { profileKey } from "../lib/profiles";

export type WidgetKind = "clock" | "weather" | "notes" | "todo" | "timer" | "calendar" | "music";
export const WIDGET_NAMES: Record<WidgetKind, string> = { clock: "Clock", weather: "Weather", notes: "Notes", todo: "To-do", timer: "Timer", calendar: "Calendar", music: "Music" };
export const ALL_WIDGETS = Object.keys(WIDGET_NAMES) as WidgetKind[];

export type Todo = { id: string; text: string; done: boolean };
export type CalEvent = { id: string; date: string; time: string; text: string };
export type Timer = { endsAt: number | null; pausedLeft: number | null; length: number; label: string };

type WidgetData = {
	open: boolean;
	order: WidgetKind[];
	notes: string;
	todos: Todo[];
	events: CalEvent[];
	place: string;
	unit: "c" | "f";
	zone: string;
	timer: Timer;
};

type WidgetStore = WidgetData & { set: (p: Partial<WidgetData>) => void; move: (kind: WidgetKind, by: number) => void };

export const useWidgets = create<WidgetStore>()(
	persist(
		(set, get) => ({
			open: false,
			order: ["clock", "weather", "todo", "notes"],
			notes: "",
			todos: [],
			events: [],
			place: "",
			unit: /^en-US|^en-LR|^my/.test(navigator.language) ? "f" : "c",
			zone: "",
			timer: { endsAt: null, pausedLeft: null, length: 5 * 60_000, label: "" },
			set: (p) => set(p),
			move: (kind, by) => {
				const order = [...get().order];
				const i = order.indexOf(kind);
				const j = Math.max(0, Math.min(order.length - 1, i + by));
				if (i < 0 || i === j) return;
				order.splice(j, 0, ...order.splice(i, 1));
				set({ order });
			},
		}),
		{ name: profileKey("shirasaya:widgets"), version: 1, partialize: ({ set: _s, move: _m, ...data }) => data },
	),
);

/** Rings when the timer ends, wherever you are in Shirasaya. Mounted once in App. */
export function useTimerAlarm() {
	const endsAt = useWidgets((s) => s.timer.endsAt);
	useEffect(() => {
		if (!endsAt) return;
		const ring = () => {
			const { timer, set } = useWidgets.getState();
			if (timer.endsAt !== endsAt) return;
			set({ timer: { ...timer, endsAt: null, pausedLeft: null } });
			playChime();
			toast(timer.label ? `Timer finished: ${timer.label}` : "Timer finished", { kind: "success", ttl: 15_000 });
		};
		const t = setTimeout(ring, Math.max(0, endsAt - Date.now()));
		return () => clearTimeout(t);
	}, [endsAt]);
}

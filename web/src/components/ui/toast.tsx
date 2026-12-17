// Animated notification toasts.
import { AnimatePresence, motion } from "motion/react";
import { CheckCircle2, Info, TriangleAlert, X } from "lucide-react";
import { create } from "zustand";
import { ease, spring } from "../../lib/motion";

type Toast = { id: number; kind: "info" | "success" | "error"; text: string; action?: { label: string; run: () => void }; ttl: number };
const useToasts = create<{ list: Toast[] }>(() => ({ list: [] }));
let seq = 0;

export function toast(text: string, opts: { kind?: Toast["kind"]; action?: Toast["action"]; ttl?: number } = {}) {
	const t: Toast = { id: ++seq, kind: opts.kind || "info", text, action: opts.action, ttl: opts.ttl ?? 3800 };
	useToasts.setState((s) => ({ list: [...s.list.slice(-3), t] }));
	if (t.ttl > 0) setTimeout(() => dismiss(t.id), t.ttl);
	return t.id;
}
export const dismiss = (id: number) => useToasts.setState((s) => ({ list: s.list.filter((t) => t.id !== id) }));

const ICON = { info: Info, success: CheckCircle2, error: TriangleAlert };

export function Toaster() {
	const list = useToasts((s) => s.list);
	return (
		<div data-toaster className="pointer-events-none fixed bottom-4 left-1/2 z-[100] flex w-[min(92vw,420px)] -translate-x-1/2 flex-col items-stretch gap-2" role="status" aria-live="polite">
			<AnimatePresence initial={false}>
				{list.map((t) => {
					const I = ICON[t.kind];
					return (
						<motion.div
							key={t.id}
							layout
							initial={{ opacity: 0, y: 16, scale: 0.96 }}
							animate={{ opacity: 1, y: 0, scale: 1, transition: spring.soft }}
							exit={{ opacity: 0, y: 8, scale: 0.97, transition: { duration: 0.15, ease: ease.in } }}
							className="lg pointer-events-auto flex items-center gap-3 rounded-[var(--radius-md)] border border-line bg-umbra-2/95 px-3.5 py-2.5 text-[length:calc(13px*var(--text,1))] text-corona shadow-[0_12px_40px_-12px_rgba(0,0,0,0.8)] backdrop-blur-md"
						>
							<I size={15} strokeWidth={1.75} className={t.kind === "error" ? "text-danger" : t.kind === "success" ? "text-ok" : "text-silver"} />
							<span className="min-w-0 flex-1">{t.text}</span>
							{t.action && (
								<button
									className="rounded-[var(--radius-xs)] px-2 py-0.5 text-[length:calc(12px*var(--text,1))] font-medium text-dawn hover:bg-penumbra"
									onClick={() => {
										t.action!.run();
										dismiss(t.id);
									}}
								>
									{t.action.label}
								</button>
							)}
							<button aria-label="Dismiss" className="text-mute hover:text-corona" onClick={() => dismiss(t.id)}>
								<X size={14} />
							</button>
						</motion.div>
					);
				})}
			</AnimatePresence>
		</div>
	);
}

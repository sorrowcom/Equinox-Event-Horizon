// Shared controls: icon buttons, tooltips, context menus, switches, sliders, selects, dialogs.
import { AnimatePresence, motion, useMotionValue, useSpring } from "motion/react";
import { type ComponentType, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { create } from "zustand";
import { ease, menuVariants, spring } from "../../lib/motion";

type IconType = ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;

/* ---------------- Tooltip ---------------- */
export function Tooltip({ label, children, side = "bottom", hint }: { label: string; children: ReactNode; side?: "bottom" | "top" | "right"; hint?: string }) {
	const [show, setShow] = useState(false);
	const ref = useRef<HTMLSpanElement>(null);
	const timer = useRef<number>(0);
	const [pos, setPos] = useState({ x: 0, y: 0 });
	const open = () => {
		timer.current = window.setTimeout(() => {
			const r = ref.current?.getBoundingClientRect();
			if (!r) return;
			setPos(side === "right" ? { x: r.right + 8, y: r.top + r.height / 2 } : { x: r.left + r.width / 2, y: side === "top" ? r.top - 8 : r.bottom + 8 });
			setShow(true);
		}, 450);
	};
	const close = () => {
		clearTimeout(timer.current);
		setShow(false);
	};
	return (
		<span ref={ref} className="inline-flex" onPointerEnter={(e) => e.pointerType === "mouse" && open()} onPointerLeave={close} onPointerDown={close} onFocus={open} onBlur={close}>
			{children}
			{createPortal(
				<AnimatePresence>
					{show && (
						<motion.div
							role="tooltip"
							initial={{ opacity: 0, y: side === "top" ? 3 : -3, scale: 0.96 }}
							animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: 0.14, ease: ease.out } }}
							exit={{ opacity: 0, transition: { duration: 0.08 } }}
							className="pointer-events-none fixed z-[120] flex items-center gap-2 whitespace-nowrap rounded-[var(--radius-sm)] border border-line bg-umbra-2 px-2 py-1 text-[length:calc(11.5px*var(--text,1))] text-corona shadow-lg"
							style={{
								left: pos.x,
								top: pos.y,
								translate: side === "right" ? "0 -50%" : side === "top" ? "-50% -100%" : "-50% 0",
							}}
						>
							{label}
							{hint && <kbd className="font-mono text-[length:calc(10.5px*var(--text,1))] text-mute">{hint}</kbd>}
						</motion.div>
					)}
				</AnimatePresence>,
				document.body,
			)}
		</span>
	);
}

/* ---------------- Icon button (with optional magnetic pull) ---------------- */
export function IconButton({
	icon: I,
	label,
	onClick,
	active,
	disabled,
	size = 15,
	className = "",
	hint,
	magnetic = false,
	tooltipSide,
	...rest
}: {
	icon: IconType;
	label: string;
	onClick?: (e: React.MouseEvent) => void;
	active?: boolean;
	disabled?: boolean;
	size?: number;
	className?: string;
	hint?: string;
	magnetic?: boolean;
	tooltipSide?: "bottom" | "top" | "right";
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onClick">) {
	const x = useSpring(useMotionValue(0), spring.snappy as never);
	const y = useSpring(useMotionValue(0), spring.snappy as never);
	const onMove = (e: React.PointerEvent<HTMLButtonElement>) => {
		if (!magnetic || e.pointerType !== "mouse") return;
		const r = e.currentTarget.getBoundingClientRect();
		x.set((e.clientX - r.left - r.width / 2) * 0.25);
		y.set((e.clientY - r.top - r.height / 2) * 0.25);
	};
	const reset = () => {
		x.set(0);
		y.set(0);
	};
	return (
		<Tooltip label={label} hint={hint} side={tooltipSide}>
			<motion.button
				type="button"
				aria-label={label}
				aria-pressed={active}
				disabled={disabled}
				onClick={onClick}
				onPointerMove={onMove}
				onPointerLeave={reset}
				whileTap={disabled ? undefined : { scale: 0.88 }}
				transition={spring.press}
				style={{ x, y }}
				className={`grid size-8 shrink-0 place-items-center rounded-[var(--radius-sm)] text-silver transition-colors duration-150 hover:bg-penumbra hover:text-corona disabled:pointer-events-none disabled:opacity-35 ${active ? "bg-penumbra text-corona" : ""} ${className}`}
				{...(rest as object)}
			>
				<I size={size} strokeWidth={1.75} />
			</motion.button>
		</Tooltip>
	);
}

/* ---------------- Context menu ---------------- */
export type MenuItem = { label: string; icon?: IconType; hint?: string; danger?: boolean; disabled?: boolean; onSelect: () => void } | { divider: true } | { heading: string };

const useMenu = create<{ open: boolean; x: number; y: number; items: MenuItem[] }>(() => ({ open: false, x: 0, y: 0, items: [] }));
export function openMenu(e: { clientX: number; clientY: number; preventDefault?: () => void }, items: MenuItem[]) {
	e.preventDefault?.();
	useMenu.setState({ open: true, x: e.clientX, y: e.clientY, items });
}
export const closeMenu = () => useMenu.setState({ open: false });

export function MenuHost() {
	const { open, x, y, items } = useMenu();
	const ref = useRef<HTMLDivElement>(null);
	const [pos, setPos] = useState({ x, y });
	const [focus, setFocus] = useState(-1);
	useLayoutEffect(() => {
		if (!open || !ref.current) return;
		const r = ref.current.getBoundingClientRect();
		setPos({ x: Math.min(x, innerWidth - r.width - 8), y: Math.min(y, innerHeight - r.height - 8) });
		setFocus(-1);
		ref.current.focus();
	}, [open, x, y]);
	useEffect(() => {
		if (!open) return;
		const close = () => closeMenu();
		addEventListener("blur", close);
		addEventListener("resize", close);
		return () => {
			removeEventListener("blur", close);
			removeEventListener("resize", close);
		};
	}, [open]);
	const actionable = items.map((it, i) => ("onSelect" in it && !it.disabled ? i : -1)).filter((i) => i >= 0);
	const onKey = (e: React.KeyboardEvent) => {
		if (e.key === "Escape") closeMenu();
		else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
			e.preventDefault();
			const cur = actionable.indexOf(focus);
			const next = e.key === "ArrowDown" ? actionable[(cur + 1) % actionable.length] : actionable[(cur - 1 + actionable.length) % actionable.length];
			setFocus(next);
		} else if (e.key === "Enter" && focus >= 0) {
			const it = items[focus];
			if ("onSelect" in it) {
				closeMenu();
				it.onSelect();
			}
		}
	};
	return createPortal(
		<AnimatePresence>
			{open && (
				<>
					<div className="fixed inset-0 z-[110]" onPointerDown={closeMenu} onContextMenu={(e) => (e.preventDefault(), closeMenu())} />
					<motion.div
						ref={ref}
						role="menu"
						tabIndex={-1}
						onKeyDown={onKey}
						variants={menuVariants}
						initial="hidden"
						animate="show"
						exit="exit"
						style={{ left: pos.x, top: pos.y, transformOrigin: "top left" }}
						className="lg lg-dense fixed z-[111] min-w-[210px] rounded-[var(--radius-md)] border border-line bg-umbra-2/98 p-1 text-[length:calc(13px*var(--text,1))] shadow-[0_18px_50px_-16px_rgba(0,0,0,0.9)] backdrop-blur-md outline-none"
					>
						{items.map((it, i) =>
							"divider" in it ? (
								<div key={i} className="mx-2 my-1 h-px bg-line" />
							) : "heading" in it ? (
								<div key={i} className="px-2.5 pb-1 pt-1.5 text-[length:calc(11px*var(--text,1))] text-mute">
									{it.heading}
								</div>
							) : (
								<motion.button
									key={i}
									role="menuitem"
									disabled={it.disabled}
									variants={{ hidden: { opacity: 0, x: -3 }, show: { opacity: 1, x: 0 } }}
									onPointerEnter={() => setFocus(i)}
									onClick={() => {
										closeMenu();
										it.onSelect();
									}}
									className={`flex w-full items-center gap-2.5 rounded-[var(--radius-sm)] px-2.5 py-1.5 text-left transition-colors disabled:opacity-40 ${focus === i ? "bg-penumbra" : ""} ${it.danger ? "text-danger" : "text-corona"}`}
								>
									{it.icon ? <it.icon size={14} strokeWidth={1.75} className={it.danger ? "" : "text-silver"} /> : <span className="w-3.5" />}
									<span className="flex-1">{it.label}</span>
									{it.hint && <kbd className="font-mono text-[length:calc(10.5px*var(--text,1))] text-mute">{it.hint}</kbd>}
								</motion.button>
							),
						)}
					</motion.div>
				</>
			)}
		</AnimatePresence>,
		document.body,
	);
}

/* ---------------- Switch / Slider / Select / Segmented ---------------- */
export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
	return (
		<button
			type="button"
			role="switch"
			aria-checked={checked}
			aria-label={label}
			onClick={() => onChange(!checked)}
			className={`relative h-[20px] w-[34px] shrink-0 rounded-full transition-colors duration-200 ${checked ? "bg-silver" : "bg-penumbra hairline"}`}
		>
			<motion.span
				layout
				transition={spring.snappy}
				className={`absolute top-[3px] size-[14px] rounded-full ${checked ? "right-[3px] bg-void" : "left-[3px] bg-mute"}`}
			/>
		</button>
	);
}

export function Slider({ value, onChange, min = 0, max = 1, step = 0.01, label, format }: { value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; label: string; format?: (v: number) => string }) {
	const pct = ((value - min) / (max - min)) * 100;
	return (
		<div className="flex w-[200px] items-center gap-3">
			<div className="relative h-5 flex-1">
				<div className="absolute top-1/2 h-[3px] w-full -translate-y-1/2 rounded-full bg-penumbra" />
				<div className="equinox-line absolute top-1/2 h-[3px] -translate-y-1/2 rounded-full" style={{ width: `${pct}%` }} />
				<div className="pointer-events-none absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-line bg-corona shadow" style={{ left: `${pct}%` }} />
				<input
					type="range"
					aria-label={label}
					min={min}
					max={max}
					step={step}
					value={value}
					onChange={(e) => onChange(Number(e.target.value))}
					className="absolute inset-0 w-full cursor-pointer opacity-0"
				/>
			</div>
			<span className="w-10 text-right font-mono text-[length:calc(11px*var(--text,1))] text-mute tabular-nums">{format ? format(value) : value.toFixed(2)}</span>
		</div>
	);
}

export function Select<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string }) {
	return (
		<select
			aria-label={label}
			value={value}
			onChange={(e) => onChange(e.target.value as T)}
			className="h-8 min-w-[150px] cursor-pointer rounded-[var(--radius-sm)] border border-line bg-umbra-2 px-2.5 text-[length:calc(12.5px*var(--text,1))] text-corona outline-none hover:border-mute"
		>
			{options.map((o) => (
				<option key={o.value} value={o.value} className="bg-umbra">
					{o.label}
				</option>
			))}
		</select>
	);
}

export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string }) {
	const id = useRef(Math.random().toString(36).slice(2)).current;
	return (
		<div role="radiogroup" aria-label={label} className="flex rounded-[var(--radius-sm)] bg-umbra-2 p-0.5 hairline">
			{options.map((o) => (
				<button
					key={o.value}
					role="radio"
					aria-checked={value === o.value}
					onClick={() => onChange(o.value)}
					className={`relative px-2.5 py-1 text-[length:calc(12px*var(--text,1))] transition-colors ${value === o.value ? "text-corona" : "text-mute hover:text-silver"}`}
				>
					{value === o.value && <motion.span layoutId={`seg-${id}`} transition={spring.snappy} className="absolute inset-0 rounded-[calc(5px*var(--corner,1))] bg-penumbra" />}
					<span className="relative">{o.label}</span>
				</button>
			))}
		</div>
	);
}

/* ---------------- Dialog / side sheet ---------------- */
export function Sheet({ open, onClose, title, icon: I, children, width = 760, actions }: { open: boolean; onClose: () => void; title: string; icon?: IconType; children: ReactNode; width?: number; actions?: ReactNode }) {
	useEffect(() => {
		if (!open) return;
		const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
		addEventListener("keydown", k);
		return () => removeEventListener("keydown", k);
	}, [open, onClose]);
	return (
		<AnimatePresence>
			{open && (
				<motion.div className="fixed inset-0 z-[60] flex items-stretch justify-center p-0 sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.15 } }}>
					<div className="absolute inset-0 bg-void/70 backdrop-blur-[3px]" onClick={onClose} />
					<motion.section
						role="dialog"
						aria-modal="true"
						aria-label={title}
						initial={{ opacity: 0, y: 18, scale: 0.985 }}
						animate={{ opacity: 1, y: 0, scale: 1, transition: spring.soft }}
						exit={{ opacity: 0, y: 10, scale: 0.99, transition: { duration: 0.14, ease: ease.in } }}
						className="lg relative flex h-full max-h-full w-full flex-col overflow-hidden border-line bg-umbra shadow-[0_30px_90px_-30px_rgba(0,0,0,0.95)] sm:h-[min(82vh,720px)] sm:rounded-[var(--radius-lg)] sm:border"
						style={{ maxWidth: width }}
					>
						<header className="flex h-12 shrink-0 items-center gap-2.5 border-b border-line px-4">
							{I && <I size={16} strokeWidth={1.75} className="text-silver" />}
							<h2 className="flex-1 text-[length:calc(14px*var(--text,1))] font-medium tracking-[-0.01em]">{title}</h2>
							{actions}
							<IconButton icon={X} label="Close" onClick={onClose} hint="Esc" />
						</header>
						<div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
					</motion.section>
				</motion.div>
			)}
		</AnimatePresence>
	);
}

export function Kbd({ combo }: { combo: string }) {
	const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
	const parts = combo.split("+").map((p) => {
		const m: Record<string, string> = { mod: isMac ? "⌘" : "Ctrl", alt: isMac ? "⌥" : "Alt", shift: "Shift", arrowright: "→", arrowleft: "←", comma: ",", equal: "=", minus: "−", enter: "Enter" };
		return m[p] || p.toUpperCase();
	});
	return (
		<span className="inline-flex gap-1">
			{parts.map((p, i) => (
				<kbd key={i} className="rounded-[calc(4px*var(--corner,1))] border border-line bg-umbra-2 px-1.5 py-px font-mono text-[length:calc(10.5px*var(--text,1))] text-silver">
					{p}
				</kbd>
			))}
		</span>
	);
}

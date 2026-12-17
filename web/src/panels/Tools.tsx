// Tools: a side panel with a calculator, a unit converter and a translator. It stays open beside
// the page while you browse. Nothing here sends text anywhere except the translator, which says
// where your text goes before you translate.
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { X, Languages, ArrowLeftRight, Copy, ExternalLink } from "lucide-react";
import { Segmented, Select } from "../components/ui/primitives";
import { calculate, formatNumber } from "../lib/calc";
import { UNIT_CATEGORIES, convert } from "../lib/units";
import { openUrl } from "../browser/actions";
import { toast } from "../components/ui/toast";
import { spring } from "../lib/motion";

type Tool = "calc" | "units" | "translate";

const field = "w-full rounded-[var(--radius-sm)] bg-umbra-2 px-3 text-[length:calc(13px*var(--text,1))] text-corona outline-none hairline focus:bg-penumbra";
const btn = "flex h-8 items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 text-[length:calc(12.5px*var(--text,1))] text-silver hairline transition-colors hover:bg-umbra-2 hover:text-corona disabled:opacity-40";

const copy = (text: string) =>
	navigator.clipboard.writeText(text).then(
		() => toast(`Copied ${text.length > 40 ? "the result" : text}`),
		() => toast("Couldn't copy. Allow clipboard access for this site and try again.", { kind: "error" }),
	);

/* ---------------- Calculator ---------------- */

const KEYS = ["(", ")", "%", "÷", "7", "8", "9", "×", "4", "5", "6", "-", "1", "2", "3", "+", "0", ".", "^", "="];

function CalculatorTool() {
	const [src, setSrc] = useState("");
	const [tape, setTape] = useState<{ q: string; a: string }[]>([]);
	const live = useMemo(() => {
		if (!src.trim()) return { ok: false, text: "" };
		try {
			return { ok: true, text: formatNumber(calculate(src)) };
		} catch (e) {
			return { ok: false, text: (e as Error).message };
		}
	}, [src]);
	const commit = () => {
		if (!live.ok) return;
		setTape((t) => [{ q: src, a: live.text }, ...t].slice(0, 20));
		setSrc(live.text);
	};
	const press = (k: string) => (k === "=" ? commit() : setSrc((s) => s + k));
	return (
		<div className="flex flex-col gap-3">
			<input
				value={src}
				onChange={(e) => setSrc(e.target.value)}
				onKeyDown={(e) => {
					if (e.key === "Enter") commit();
					if (e.key === "Escape" && src) (e.stopPropagation(), setSrc(""));
				}}
				autoFocus
				placeholder="12 × (3 + 4)"
				aria-label="Calculation"
				className={`${field} h-11 font-mono text-[length:calc(16px*var(--text,1))]`}
			/>
			<output aria-live="polite" aria-label="Result" className={`min-h-[34px] text-right font-mono ${live.ok ? "text-[length:calc(22px*var(--text,1))] text-corona" : "text-[length:calc(12px*var(--text,1))] text-mute"}`}>
				{live.ok ? `= ${live.text}` : live.text}
			</output>
			<div className="grid grid-cols-4 gap-1.5">
				{KEYS.map((k) => (
					<button key={k} onClick={() => press(k)} aria-label={k === "=" ? "Equals" : undefined} className={`h-10 rounded-[var(--radius-sm)] font-mono text-[length:calc(15px*var(--text,1))] transition-colors ${k === "=" ? "bg-corona text-void hover:opacity-90" : "bg-umbra-2 text-silver hairline hover:bg-penumbra hover:text-corona"}`}>
						{k}
					</button>
				))}
				<button onClick={() => setSrc((s) => s.slice(0, -1))} className="col-span-2 h-9 rounded-[var(--radius-sm)] text-[length:calc(12.5px*var(--text,1))] text-silver hairline hover:bg-umbra-2">
					Delete last
				</button>
				<button onClick={() => setSrc("")} className="col-span-2 h-9 rounded-[var(--radius-sm)] text-[length:calc(12.5px*var(--text,1))] text-silver hairline hover:bg-umbra-2">
					Clear
				</button>
			</div>
			<p className="text-[length:calc(11.5px*var(--text,1))] leading-relaxed text-mute">Also: sqrt, abs, sin, cos, tan, ln, log, round, pi, e and mod. Angles are in radians.</p>
			{tape.length > 0 && (
				<ul className="flex flex-col gap-1 border-t border-line pt-3" aria-label="Earlier results">
					{tape.map((t, i) => (
						<li key={i}>
							<button onClick={() => setSrc(t.a)} className="flex w-full justify-between gap-3 rounded-[var(--radius-sm)] px-2 py-1 text-left font-mono text-[length:calc(12px*var(--text,1))] text-mute hover:bg-umbra-2 hover:text-silver">
								<span className="truncate">{t.q}</span>
								<span className="text-silver">{t.a}</span>
							</button>
						</li>
					))}
				</ul>
			)}
		</div>
	);
}

/* ---------------- Unit converter ---------------- */

function UnitsTool() {
	const [catId, setCatId] = useState("length");
	const cat = UNIT_CATEGORIES.find((c) => c.id === catId)!;
	const [from, setFrom] = useState(cat.units[2]?.id ?? cat.units[0].id);
	const [to, setTo] = useState(cat.units[5]?.id ?? cat.units[1].id);
	const [value, setValue] = useState("1");
	const pick = (id: string) => {
		const c = UNIT_CATEGORIES.find((x) => x.id === id)!;
		setCatId(id);
		setFrom(c.units[0].id);
		setTo(c.units[1].id);
	};
	let result = "";
	try {
		const v = value.trim() ? calculate(value) : NaN;
		result = Number.isNaN(v) ? "" : formatNumber(convert(cat, from, to, v));
	} catch {
		result = "";
	}
	const opts = cat.units.map((u) => ({ value: u.id, label: u.name }));
	return (
		<div className="flex flex-col gap-3">
			<Select label="What to convert" value={catId} onChange={pick} options={UNIT_CATEGORIES.map((c) => ({ value: c.id, label: c.name }))} />
			<input value={value} onChange={(e) => setValue(e.target.value)} inputMode="decimal" aria-label="Amount" className={`${field} h-11 font-mono text-[length:calc(16px*var(--text,1))]`} />
			<Select label="From" value={from} onChange={setFrom} options={opts} />
			<button
				onClick={() => {
					setFrom(to);
					setTo(from);
				}}
				aria-label="Swap units"
				className={`${btn} self-center`}
			>
				<ArrowLeftRight size={13} /> Swap
			</button>
			<Select label="To" value={to} onChange={setTo} options={opts} />
			<div className="flex items-center gap-2 rounded-[var(--radius-md)] bg-void p-3 hairline">
				<output aria-live="polite" aria-label="Converted amount" className="min-w-0 flex-1 truncate font-mono text-[length:calc(20px*var(--text,1))] text-corona">
					{result || <span className="text-[length:calc(12px*var(--text,1))] text-mute">Type an amount, like 12 or 3 × 4</span>}
				</output>
				{result && (
					<button onClick={() => copy(result)} aria-label="Copy result" className="grid size-8 place-items-center rounded-[var(--radius-sm)] text-mute hover:text-corona">
						<Copy size={13} />
					</button>
				)}
			</div>
		</div>
	);
}

/* ---------------- Translator ---------------- */

const LANGS: [string, string][] = [
	["en", "English"],
	["es", "Spanish"],
	["fr", "French"],
	["de", "German"],
	["it", "Italian"],
	["pt", "Portuguese"],
	["nl", "Dutch"],
	["pl", "Polish"],
	["ru", "Russian"],
	["uk", "Ukrainian"],
	["tr", "Turkish"],
	["ar", "Arabic"],
	["hi", "Hindi"],
	["ja", "Japanese"],
	["ko", "Korean"],
	["zh", "Chinese (Simplified)"],
	["vi", "Vietnamese"],
	["id", "Indonesian"],
];
const langName = (code: string) => LANGS.find(([c]) => c === code)?.[1] ?? code;

// Chrome's on-device Translator and LanguageDetector APIs (desktop Chrome 138+). Text stays on the device.
type OnDevice = {
	availability: (o: { sourceLanguage: string; targetLanguage: string }) => Promise<string>;
	create: (o: { sourceLanguage: string; targetLanguage: string }) => Promise<{ translate: (t: string) => Promise<string> }>;
};
type Detector = { create: () => Promise<{ detect: (t: string) => Promise<{ detectedLanguage: string; confidence: number }[]> }> };
const onDevice = () => (globalThis as { Translator?: OnDevice }).Translator;
const detector = () => (globalThis as { LanguageDetector?: Detector }).LanguageDetector;

type Engine = "device" | "ai" | "site";

function TranslateTool() {
	const [text, setText] = useState("");
	const [target, setTarget] = useState(() => (navigator.language.slice(0, 2) === "en" ? "es" : "en"));
	const [out, setOut] = useState("");
	const [busy, setBusy] = useState(false);
	const [ai, setAi] = useState<string | null>(null);
	const engine: Engine = onDevice() ? "device" : ai ? "ai" : "site";
	useEffect(() => {
		fetch("/api/ai/models")
			.then((r) => (r.ok ? r.json() : null))
			.then((m) => setAi(m?.enabled ? m.models[0].id : null))
			.catch(() => setAi(null));
	}, []);

	const viaDevice = async () => {
		let source = "en";
		const d = detector();
		if (d) {
			const best = (await (await d.create()).detect(text))[0];
			if (best?.detectedLanguage && best.detectedLanguage !== "und") source = best.detectedLanguage;
		}
		if (source === target) return text;
		const api = onDevice()!;
		const state = await api.availability({ sourceLanguage: source, targetLanguage: target });
		if (state === "unavailable") throw new Error(`This browser can't translate ${langName(source)} into ${langName(target)} on this device.`);
		if (state !== "available") toast(`Downloading the ${langName(source)} to ${langName(target)} language pack. This happens once.`);
		return (await api.create({ sourceLanguage: source, targetLanguage: target })).translate(text);
	};
	const viaAi = async () => {
		const r = await fetch("/api/ai/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ model: ai, task: "translate", lang: langName(target), messages: [{ role: "user", content: text }] }) });
		if (!r.ok || !r.body) throw new Error((await r.json().catch(() => ({}))).error || `The server answered ${r.status}. Try again.`);
		let acc = "";
		for (const line of (await r.text()).split("\n")) {
			if (!line.trim()) continue;
			const ev = JSON.parse(line);
			if (ev.t === "text") acc += ev.v;
			if (ev.t === "error") throw new Error(ev.message);
		}
		return acc;
	};
	const openSite = () => openUrl(`https://translate.google.com/?sl=auto&tl=${target}&op=translate&text=${encodeURIComponent(text.slice(0, 5000))}`, { newTab: true });
	const run = async () => {
		if (!text.trim()) return;
		if (engine === "site") return openSite();
		setBusy(true);
		setOut("");
		try {
			setOut(engine === "device" ? await viaDevice() : await viaAi());
		} catch (e) {
			setOut("");
			// Google receives the text only if the user picks this.
			toast(`Couldn't translate. ${(e as Error).message}`, { kind: "error", ttl: 9000, action: { label: "Use Google Translate", run: openSite } });
		} finally {
			setBusy(false);
		}
	};
	const where = engine === "device" ? "Translated on this device by your browser. Your text isn't sent anywhere." : engine === "ai" ? "Translated by this server's AI. Your text goes to the server and its AI provider." : "Opens Google Translate in a new tab with your text. Google receives the text.";
	return (
		<div className="flex flex-col gap-3">
			<textarea value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.ctrlKey || e.metaKey) && void run()} maxLength={5000} rows={5} placeholder="Type or paste text" aria-label="Text to translate" className={`${field} resize-y py-2.5 leading-relaxed`} />
			<div className="flex items-center gap-2">
				<span className="text-[length:calc(12px*var(--text,1))] text-mute">Into</span>
				<Select label="Translate into" value={target} onChange={setTarget} options={LANGS.map(([c, n]) => ({ value: c, label: n }))} />
				<button onClick={run} disabled={!text.trim() || busy} className={`${btn} ml-auto`}>
					{engine === "site" ? <ExternalLink size={13} /> : <Languages size={13} />} {busy ? "Translating…" : engine === "site" ? "Open translation" : "Translate"}
				</button>
			</div>
			<p className="text-[length:calc(11.5px*var(--text,1))] leading-relaxed text-mute">{where}</p>
			{out && (
				<div className="rounded-[var(--radius-md)] bg-void p-3 hairline">
					<p className="whitespace-pre-wrap text-[length:calc(13px*var(--text,1))] leading-relaxed text-corona" aria-live="polite">
						{out}
					</p>
					<button onClick={() => copy(out)} className={`${btn} mt-2`}>
						<Copy size={13} /> Copy
					</button>
				</div>
			)}
		</div>
	);
}

export default function Tools({ open, onClose }: { open: boolean; onClose: () => void }) {
	const [tool, setTool] = useState<Tool>("calc");
	useEffect(() => {
		if (!open) return;
		const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
		addEventListener("keydown", k);
		return () => removeEventListener("keydown", k);
	}, [open, onClose]);
	return (
		<AnimatePresence>
			{open && (
				<motion.aside
					key="tools"
					role="dialog"
					aria-label="Tools"
					initial={{ x: 40, opacity: 0 }}
					animate={{ x: 0, opacity: 1 }}
					exit={{ x: 40, opacity: 0 }}
					transition={spring.soft}
					className="lg lg-dense fixed bottom-3 right-3 top-[62px] z-[60] flex w-[min(360px,calc(100vw-24px))] flex-col overflow-hidden rounded-[var(--radius-lg)] border border-line bg-umbra/80 shadow-2xl"
				>
					<header className="flex items-center gap-2 border-b border-line px-4 py-3">
						<h2 className="mr-auto text-[length:calc(14px*var(--text,1))] font-medium text-corona">Tools</h2>
						<button onClick={onClose} aria-label="Close tools" className="grid size-8 place-items-center rounded-[var(--radius-sm)] text-silver hover:bg-umbra-2">
							<X size={16} />
						</button>
					</header>
					<div className="border-b border-line px-4 py-2.5">
						<Segmented<Tool>
							label="Tool"
							value={tool}
							onChange={setTool}
							options={[
								{ value: "calc", label: "Calculator" },
								{ value: "units", label: "Converter" },
								{ value: "translate", label: "Translator" },
							]}
						/>
					</div>
					<div className="flex-1 overflow-y-auto p-4">{tool === "calc" ? <CalculatorTool /> : tool === "units" ? <UnitsTool /> : <TranslateTool />}</div>
				</motion.aside>
			)}
		</AnimatePresence>
	);
}


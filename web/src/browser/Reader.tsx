// Reading mode: the page's article text, re-set in Shirasaya's own type. Text is copied as plain
// strings (never HTML), so nothing from the page runs here.
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { BookOpen, Minus, Plus, X } from "lucide-react";
import { useStore } from "../state/store";
import { readerContent, type ReaderBlock } from "./frames";
import { toast } from "../components/ui/toast";
import { hostOf } from "../lib/url";
import { ease } from "../lib/motion";

function Block({ b }: { b: ReaderBlock }) {
	switch (b.tag) {
		case "h1":
		case "h2":
			return <h2 className="mb-3 mt-9 text-[1.45em] font-semibold leading-tight tracking-[-0.015em] text-corona">{b.text}</h2>;
		case "h3":
			return <h3 className="mb-2 mt-7 text-[1.15em] font-semibold text-corona">{b.text}</h3>;
		case "li":
			return <li className="mb-1.5 ml-5 list-disc">{b.text}</li>;
		case "blockquote":
			return <blockquote className="my-5 border-l-2 border-line pl-4 italic text-silver">{b.text}</blockquote>;
		case "pre":
			return <pre className="my-5 overflow-x-auto rounded-[var(--radius-sm)] bg-umbra-2 p-4 font-mono text-[0.8em] leading-relaxed">{b.text}</pre>;
		case "img":
			return b.src ? <img src={b.src} alt={b.text} loading="lazy" className="my-6 max-h-[60vh] rounded-[var(--radius-md)]" /> : null;
		default:
			return <p className="mb-[1.1em]">{b.text}</p>;
	}
}

export function Reader() {
	const open = useStore((s) => s.reader);
	const tab = useStore((s) => s.tabs.find((t) => t.id === s.activeId)!);
	const [size, setSize] = useState(19);
	const [content, setContent] = useState<ReturnType<typeof readerContent>>(null);
	useEffect(() => {
		if (!open) return setContent(null);
		const c = readerContent(tab.id);
		if (!c) {
			toast("This page has no article Shirasaya can show in reading mode");
			useStore.getState().setUI({ reader: false });
			return;
		}
		setContent(c);
		const k = (e: KeyboardEvent) => e.key === "Escape" && useStore.getState().setUI({ reader: false });
		addEventListener("keydown", k);
		return () => removeEventListener("keydown", k);
	}, [open, tab.id, tab.url]);
	if (!open || !content) return null;
	const words = content.blocks.reduce((n, b) => n + b.text.split(/\s+/).length, 0);
	return (
		<motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} className="absolute inset-0 z-20 overflow-y-auto bg-void" role="dialog" aria-label="Reading mode">
			<div className="sticky top-0 z-10 flex items-center gap-1 bg-void/85 px-4 py-2 backdrop-blur-md">
				<BookOpen size={14} className="text-mute" />
				<span className="ml-1.5 flex-1 text-[length:calc(12px*var(--text,1))] text-mute">
					{hostOf(tab.url)}, about {Math.max(1, Math.round(words / 230))} min read
				</span>
				<button aria-label="Smaller text" onClick={() => setSize((v) => Math.max(15, v - 1))} className="grid size-8 place-items-center rounded-[calc(8px*var(--corner,1))] text-silver hover:bg-umbra-2">
					<Minus size={14} />
				</button>
				<button aria-label="Larger text" onClick={() => setSize((v) => Math.min(26, v + 1))} className="grid size-8 place-items-center rounded-[calc(8px*var(--corner,1))] text-silver hover:bg-umbra-2">
					<Plus size={14} />
				</button>
				<button aria-label="Close reading mode" onClick={() => useStore.getState().setUI({ reader: false })} className="ml-1 flex h-8 items-center gap-1.5 rounded-[calc(8px*var(--corner,1))] px-2.5 text-[length:calc(12.5px*var(--text,1))] text-silver hover:bg-umbra-2 hover:text-corona">
					<X size={14} /> Close
				</button>
			</div>
			<motion.article initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.6, ease: ease.out }} className="mx-auto max-w-[66ch] px-6 pb-24 pt-8 font-[Georgia,'Iowan_Old_Style',serif] leading-[1.7] text-silver" style={{ fontSize: size }}>
				<h1 className="mb-2 font-sans text-[1.9em] font-semibold leading-[1.15] tracking-[-0.025em] text-corona">{content.title}</h1>
				{content.byline && <p className="mb-8 font-sans text-[0.7em] text-mute">{content.byline}</p>}
				{content.blocks.map((b, i) => (
					<Block key={i} b={b} />
				))}
			</motion.article>
		</motion.div>
	);
}

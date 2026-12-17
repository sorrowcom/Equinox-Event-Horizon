// Shirasaya AI: a sidebar that streams replies from the AI provider the server's operator set up.
// Nothing is sent until the user sends a message; page text is read only when they ask for a summary.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { Sparkles, X, Plus, Square, ArrowUp, Copy, FileText, History, Trash2, RotateCcw, Pencil, Download, Search } from "lucide-react";
import { useStore } from "../state/store";
import { getFrame } from "../browser/frames";
import { openUrl } from "../browser/actions";
import { HOME, hostOf } from "../lib/url";
import { IconButton } from "../components/ui/primitives";
import { toast } from "../components/ui/toast";
import { spring } from "../lib/motion";
import { profileKey } from "../lib/profiles";

type Msg = { role: "user" | "assistant"; content: string; label?: string; note?: string; task?: Task | "summarize" };
type Chat = { id: string; title: string; model: string; at: number; messages: Msg[] };
type Task = "chat" | "write" | "code" | "translate" | "explain";
const TASKS: { value: Task; label: string }[] = [
	{ value: "chat", label: "Chat" },
	{ value: "write", label: "Write" },
	{ value: "code", label: "Code" },
	{ value: "translate", label: "Translate" },
	{ value: "explain", label: "Explain" },
];
const PAGE_LIMIT = 60_000;

const useChats = create<{ chats: Chat[]; currentId: string | null; model: string; pageOk: boolean; save: (c: Chat) => void; remove: (id: string) => void; select: (id: string | null) => void; setModel: (m: string) => void; allowPages: () => void }>()(
	persist(
		(set) => ({
			chats: [],
			currentId: null,
			model: "",
			// Set once the user ticks "Don't ask again" when sharing a page's text.
			pageOk: false,
			save: (c) => set((s) => ({ chats: [c, ...s.chats.filter((x) => x.id !== c.id)].slice(0, 30), currentId: c.id })),
			remove: (id) => set((s) => ({ chats: s.chats.filter((c) => c.id !== id), currentId: s.currentId === id ? null : s.currentId })),
			select: (id) => set({ currentId: id }),
			setModel: (model) => set({ model }),
			allowPages: () => set({ pageOk: true }),
		}),
		{ name: profileKey("equinox:ai") },
	),
);

type Models = { enabled: boolean; models: { id: string; provider: string }[] } | "error" | null;

export default function Assistant({ open, onClose }: { open: boolean; onClose: () => void }) {
	const { chats, currentId, model, pageOk, save, remove, select, setModel, allowPages } = useChats();
	const chat = chats.find((c) => c.id === currentId) || null;
	const [models, setModels] = useState<Models>(null);
	const [task, setTask] = useState<Task>("chat");
	const [lang, setLang] = useState("English");
	const [input, setInput] = useState("");
	const [live, setLive] = useState<Msg | null>(null);
	const [busy, setBusy] = useState(false);
	const [askPage, setAskPage] = useState<{ host: string; always: boolean } | null>(null);
	const [history, setHistory] = useState<string | null>(null);
	const ctl = useRef<AbortController | null>(null);
	const scroller = useRef<HTMLDivElement>(null);

	useEffect(() => {
		if (!open || (models && models !== "error")) return;
		fetch("/api/ai/models")
			.then((r) => (r.ok ? r.json() : Promise.reject()))
			.then((m) => {
				setModels(m);
				if (m.models.length && !m.models.some((x: { id: string }) => x.id === useChats.getState().model)) setModel(m.models[0].id);
			})
			.catch(() => setModels("error"));
	}, [open, models, setModel]);
	useEffect(() => {
		scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
	}, [live?.content, chat?.messages.length]);
	useEffect(() => {
		if (!open) return;
		const k = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
		addEventListener("keydown", k);
		return () => removeEventListener("keydown", k);
	}, [open, busy, onClose]);

	async function send(msg: Msg, sendTask: Task | "summarize" = task, from: Chat | null = chat) {
		if (busy || !model) return;
		msg = { ...msg, task: sendTask };
		const base: Chat = from || { id: crypto.randomUUID(), title: (msg.label || msg.content).slice(0, 60), model, at: Date.now(), messages: [] };
		const withUser = { ...base, model, at: Date.now(), messages: [...base.messages, msg] };
		save(withUser);
		setBusy(true);
		const reply: Msg = { role: "assistant", content: "" };
		setLive(reply);
		ctl.current = new AbortController();
		try {
			const r = await fetch("/api/ai/chat", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ model, task: sendTask, lang, messages: withUser.messages.map(({ role, content }) => ({ role, content })) }),
				signal: ctl.current.signal,
			});
			if (!r.ok || !r.body) {
				const e = await r.json().catch(() => ({}));
				throw new Error(e.error || (r.status === 429 ? "You've sent a lot of messages. Wait a minute, then try again." : `The server answered ${r.status}. Try again.`));
			}
			const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
			let buf = "";
			for (;;) {
				const { value, done } = await reader.read();
				if (done) break;
				buf += value;
				const lines = buf.split("\n");
				buf = lines.pop() || "";
				for (const l of lines) {
					if (!l.trim()) continue;
					const ev = JSON.parse(l);
					if (ev.t === "text") reply.content += ev.v;
					else if (ev.t === "refusal") reply.note = "The model declined to answer this.";
					else if (ev.t === "error") reply.note = ev.message;
					else if (ev.t === "done" && ev.stop === "max_tokens") reply.note = "The reply hit the server's length limit, so it ends early.";
					setLive({ ...reply });
				}
			}
		} catch (e) {
			if ((e as Error).name === "AbortError") reply.note = "Stopped.";
			else reply.note = (e as Error).message || "The reply stopped. Try again.";
		}
		ctl.current = null;
		setBusy(false);
		setLive(null);
		// Only keep a reply that has text: the server needs the conversation to alternate.
		if (reply.content.trim()) return save({ ...withUser, messages: [...withUser.messages, reply] });
		// Nothing came back: take the message out again and put it back in the box to retry.
		save({ ...withUser, messages: withUser.messages.slice(0, -1) });
		if (sendTask !== "summarize") setInput(msg.content);
		toast(reply.note || "No reply came back. Try again.");
	}

	function submit() {
		const text = input.trim();
		if (!text) return;
		setInput("");
		void send({ role: "user", content: text, label: task !== "chat" ? `${TASKS.find((t) => t.value === task)!.label}${task === "translate" ? ` into ${lang}` : ""}` : undefined });
	}

	/** Sends the last question again in place of the last reply. */
	function regenerate() {
		if (!chat || busy) return;
		const i = chat.messages.length - 2;
		const q = chat.messages[i];
		if (q?.role !== "user") return;
		void send(q, q.task || "chat", { ...chat, messages: chat.messages.slice(0, i) });
	}

	/** Puts a question back in the box and drops it and everything after it. */
	function edit(i: number) {
		if (!chat || busy) return;
		const q = chat.messages[i];
		save({ ...chat, messages: chat.messages.slice(0, i) });
		if (q.task && q.task !== "summarize") setTask(q.task);
		setInput(q.content);
	}

	function exportChat() {
		if (!chat) return;
		const md = [`# ${chat.title || "Shirasaya AI chat"}`, `Model: ${chat.model}. Exported ${new Date().toLocaleString()}.`, ...chat.messages.map((m) => `## ${m.role === "user" ? "You" : "Shirasaya AI"}${m.label ? ` (${m.label})` : ""}\n\n${m.label?.startsWith("Summarize") ? "(page text not included)" : m.content}`)].join("\n\n");
		const a = document.createElement("a");
		a.href = URL.createObjectURL(new Blob([md + "\n"], { type: "text/markdown" }));
		a.download = `${(chat.title || "chat").replace(/[^\w -]+/g, "").trim().slice(0, 60) || "chat"}.md`;
		a.click();
		setTimeout(() => URL.revokeObjectURL(a.href), 1000);
	}

	function summarize() {
		const s = useStore.getState();
		const tab = s.tabs.find((t) => t.id === s.activeId);
		if (!tab || tab.url === HOME) return toast("Open a page in a tab first, then ask for a summary.");
		if (!pageOk) return setAskPage({ host: hostOf(tab.url) || tab.url, always: false });
		sharePage();
	}

	function sharePage() {
		const s = useStore.getState();
		const tab = s.tabs.find((t) => t.id === s.activeId);
		const doc = tab ? getFrame(tab.id)?.el.contentDocument : null;
		let text = "";
		try {
			text = (doc?.body?.innerText || "").replace(/\n{3,}/g, "\n\n").trim();
		} catch {}
		if (!tab || !text) return toast("Open a page in a tab first, then ask for a summary.");
		const cut = text.length > PAGE_LIMIT;
		void send(
			{ role: "user", content: `<page title="${tab.title.replace(/"/g, "'")}" url="${tab.url}">\n${text.slice(0, PAGE_LIMIT)}\n</page>`, label: `Summarize this page: ${tab.title || tab.url}`, note: cut ? `Only the first ${PAGE_LIMIT.toLocaleString()} characters of the page were sent.` : undefined },
			"summarize",
		);
	}

	const list = models && models !== "error" ? models.models : [];
	const provider = list.find((m) => m.id === model)?.provider || "the AI provider";
	const found = history === null ? [] : chats.filter((c) => !history || (c.title + " " + c.messages.map((m) => (m.label?.startsWith("Summarize") ? m.label : m.content)).join(" ")).toLowerCase().includes(history.toLowerCase()));
	const ready = models && models !== "error" && models.enabled;
	const messages = [...(chat?.messages || []), ...(live ? [live] : [])];

	return (
		<AnimatePresence>
			{open && (
				<motion.aside
					aria-label="Shirasaya AI"
					initial={{ x: 40, opacity: 0 }}
					animate={{ x: 0, opacity: 1, transition: spring.soft }}
					exit={{ x: 40, opacity: 0, transition: { duration: 0.15 } }}
					className="lg lg-dense fixed bottom-0 right-0 top-0 z-[58] flex w-full flex-col border-l border-line bg-umbra/95 shadow-[0_0_80px_-20px_rgba(0,0,0,0.9)] backdrop-blur-xl sm:w-[420px]"
				>
					<header className="flex h-12 shrink-0 items-center gap-2 border-b border-line px-3">
						<Sparkles size={16} strokeWidth={1.75} className="text-silver" />
						<h2 className="flex-1 text-[length:calc(14px*var(--text,1))] font-medium">Shirasaya AI</h2>
						<IconButton
							icon={History}
							label="Past chats"
							disabled={!chats.length}
							onClick={() => setHistory(history === null ? "" : null)}
						/>
						{chat && <IconButton icon={Download} label="Export this chat as Markdown" onClick={exportChat} />}
						<IconButton icon={Plus} label="New chat" onClick={() => !busy && (select(null), setHistory(null))} />
						{chat && <IconButton icon={Trash2} label="Delete this chat" onClick={() => {
							if (busy) return;
							const gone = chat;
							remove(gone.id);
							toast(`Deleted "${gone.title}"`, { action: { label: "Undo", run: () => save(gone) } });
						}} />}
						<IconButton icon={X} label="Close" hint="Esc" onClick={onClose} />
					</header>

					{history !== null && (
						<div className="flex max-h-[50%] shrink-0 flex-col border-b border-line">
							<label className="m-3 flex h-8 items-center gap-2 rounded-[calc(10px*var(--corner,1))] bg-umbra-2 px-2.5 hairline">
								<Search size={13} className="text-mute" />
								<input autoFocus value={history} onChange={(e) => setHistory(e.target.value)} placeholder="Search past chats" aria-label="Search past chats" className="flex-1 bg-transparent text-[length:calc(13px*var(--text,1))] outline-none placeholder:text-mute" />
							</label>
							<ul className="min-h-0 overflow-y-auto px-2 pb-2">
								{found.map((c) => (
									<li key={c.id}>
										<button onClick={() => (select(c.id), setHistory(null))} className={`flex w-full items-baseline gap-2 rounded-[calc(8px*var(--corner,1))] px-2 py-1.5 text-left text-[length:calc(13px*var(--text,1))] hover:bg-umbra-2 ${c.id === currentId ? "text-corona" : "text-silver"}`}>
											<span className="flex-1 truncate">{c.title || "Untitled chat"}</span>
											<span className="shrink-0 text-[length:calc(11px*var(--text,1))] text-mute">{new Date(c.at).toLocaleDateString()}</span>
										</button>
									</li>
								))}
								{!found.length && <li className="px-2 py-1.5 text-[length:calc(13px*var(--text,1))] text-mute">No chats match.</li>}
							</ul>
						</div>
					)}
					<div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
						{models === null && <p className="text-[length:calc(13px*var(--text,1))] text-mute">Checking which models this server offers…</p>}
						{models === "error" && <p className="text-[length:calc(13px*var(--text,1))] text-silver">Couldn't reach the server to list models. Check the connection, then close and reopen Shirasaya AI.</p>}
						{models && models !== "error" && !models.enabled && (
							<div className="space-y-2 text-[length:calc(13px*var(--text,1))] leading-relaxed text-silver">
								<p className="text-corona">Shirasaya AI isn't set up on this server.</p>
								<p>The person running the server can turn it on with an Anthropic API key or a local model server such as Ollama. The setup is in docs/DEPLOYMENT.md under Shirasaya AI. Keys stay on the server and are never sent to your browser.</p>
							</div>
						)}
						{ready && !messages.length && (
							<div className="space-y-3 text-[length:calc(13px*var(--text,1))] leading-relaxed text-silver">
								<p>Ask anything, or have it write, fix code, translate or explain. Replies come from {list.find((m) => m.id === model)?.provider || "the model you pick"} through this server.</p>
								<p className="text-mute">Shirasaya only reads a page when you choose Summarize this page, and asks before sending it. Messages go to the server's AI provider; check with the server's operator how they handle them.</p>
							</div>
						)}
						<ul className="space-y-4">
							{messages.map((m, i) => (
								<li key={i} className={m.role === "user" ? "flex justify-end" : ""}>
									{m.role === "user" ? (
										<div className="max-w-[88%] whitespace-pre-wrap break-words rounded-[calc(14px*var(--corner,1))] bg-umbra-2 px-3 py-2 text-[length:calc(13.5px*var(--text,1))] hairline">
											{m.label && <div className="mb-0.5 text-[length:calc(11.5px*var(--text,1))] text-mute">{m.label}</div>}
											{m.label?.startsWith("Summarize") ? null : m.content}
											{m.note && <div className="mt-1 text-[length:calc(11.5px*var(--text,1))] text-mute">{m.note}</div>}
											{!busy && !m.label?.startsWith("Summarize") && (
												<button onClick={() => edit(i)} className="mt-1 flex items-center gap-1 text-[length:calc(11.5px*var(--text,1))] text-mute hover:text-corona">
													<Pencil size={11} /> Edit
												</button>
											)}
										</div>
									) : (
										<div className="group text-[length:calc(13.5px*var(--text,1))] leading-relaxed text-corona">
											{m.content ? <Markdown text={m.content} /> : !m.note && <span className="inline-block h-3 w-1.5 animate-pulse bg-silver" aria-label="Writing" />}
											{m.note && <p className="mt-1 text-[length:calc(12px*var(--text,1))] text-warn">{m.note}</p>}
											{m.content && m !== live && (
												<div className="mt-1 flex gap-3 text-[length:calc(11.5px*var(--text,1))] text-mute">
													<button onClick={() => navigator.clipboard.writeText(m.content).then(() => toast("Copied"))} className="flex items-center gap-1 hover:text-corona">
														<Copy size={11} /> Copy
													</button>
													{!busy && i === messages.length - 1 && (
														<button onClick={regenerate} className="flex items-center gap-1 hover:text-corona">
															<RotateCcw size={11} /> Regenerate
														</button>
													)}
												</div>
											)}
										</div>
									)}
								</li>
							))}
						</ul>
					</div>

					{ready && askPage && (
						<div role="dialog" aria-label="Share this page with Shirasaya AI?" className="mx-3 mb-2 space-y-2 rounded-[calc(14px*var(--corner,1))] bg-umbra-2 p-3 text-[length:calc(13px*var(--text,1))] leading-relaxed text-silver hairline">
							<p className="text-corona">Send this page's text to {provider}?</p>
							<p>Shirasaya will read the visible text of {askPage.host} (up to {PAGE_LIMIT.toLocaleString()} characters) and send it through this server to {provider} to summarize. Don't share pages with private information you wouldn't paste yourself.</p>
							<label className="flex items-center gap-2 text-[length:calc(12px*var(--text,1))]">
								<input type="checkbox" checked={askPage.always} onChange={(e) => setAskPage({ ...askPage, always: e.target.checked })} /> Don't ask again
							</label>
							<div className="flex justify-end gap-2">
								<button onClick={() => setAskPage(null)} className="h-7 rounded-full px-3 text-[length:calc(12px*var(--text,1))] hairline hover:bg-penumbra">
									Cancel
								</button>
								<button
									onClick={() => {
										if (askPage.always) allowPages();
										setAskPage(null);
										sharePage();
									}}
									className="h-7 rounded-full bg-corona px-3 text-[length:calc(12px*var(--text,1))] text-void"
								>
									Send page text
								</button>
							</div>
						</div>
					)}
					{ready && (
						<footer className="shrink-0 space-y-2 border-t border-line p-3">
							<div className="flex flex-wrap items-center gap-1.5">
								<button onClick={summarize} disabled={busy} className="flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[length:calc(12px*var(--text,1))] text-silver hairline hover:bg-umbra-2 hover:text-corona disabled:opacity-50">
									<FileText size={12} /> Summarize this page
								</button>
								<select value={task} onChange={(e) => setTask(e.target.value as Task)} aria-label="What to do" className="h-7 rounded-full bg-transparent px-2 text-[length:calc(12px*var(--text,1))] text-silver hairline outline-none">
									{TASKS.map((t) => (
										<option key={t.value} value={t.value}>
											{t.label}
										</option>
									))}
								</select>
								{task === "translate" && <input value={lang} onChange={(e) => setLang(e.target.value)} aria-label="Translate into" maxLength={40} className="h-7 w-24 rounded-full bg-transparent px-2.5 text-[length:calc(12px*var(--text,1))] text-silver hairline outline-none" />}
								<select value={model} onChange={(e) => setModel(e.target.value)} aria-label="Model" className="ml-auto h-7 max-w-[150px] truncate rounded-full bg-transparent px-2 text-[length:calc(12px*var(--text,1))] text-mute hairline outline-none">
									{list.map((m) => (
										<option key={m.id} value={m.id}>
											{m.id}
										</option>
									))}
								</select>
							</div>
							<div className="flex items-end gap-2 rounded-[calc(14px*var(--corner,1))] bg-umbra-2 p-1.5 hairline focus-within:bg-penumbra">
								<textarea
									value={input}
									onChange={(e) => setInput(e.target.value)}
									onKeyDown={(e) => {
										if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) (e.preventDefault(), submit());
									}}
									rows={Math.min(6, Math.max(1, input.split("\n").length))}
									placeholder={task === "translate" ? `Text to translate into ${lang}` : "Message Shirasaya AI"}
									aria-label="Message"
									className="max-h-40 min-h-[34px] flex-1 resize-none bg-transparent px-2 py-1.5 text-[length:calc(13.5px*var(--text,1))] outline-none placeholder:text-mute"
								/>
								{busy ? (
									<IconButton icon={Square} label="Stop" onClick={() => ctl.current?.abort()} />
								) : (
									<button onClick={submit} disabled={!input.trim()} aria-label="Send" className="grid size-8 shrink-0 place-items-center rounded-[calc(10px*var(--corner,1))] bg-corona text-void disabled:opacity-30">
										<ArrowUp size={15} />
									</button>
								)}
							</div>
						</footer>
					)}
				</motion.aside>
			)}
		</AnimatePresence>
	);
}

// ---- Markdown, rendered to React nodes (never raw HTML) ----

const KW = /\b(const|let|var|function|return|if|else|for|while|do|switch|case|break|continue|class|extends|new|import|from|export|default|async|await|try|catch|finally|throw|typeof|instanceof|in|of|def|lambda|pass|elif|self|None|True|False|null|undefined|true|false|fn|pub|struct|impl|use|mut|match|type|interface|enum|public|private|static|void|int|string|bool)\b/;
const TOKENS = /(\/\/[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_]\w*\b)/g;
function highlight(code: string, lang: string): ReactNode[] {
	const hashComments = /^(py|python|sh|bash|shell|ruby|rb|yaml|yml|toml|r|ps1|powershell)$/i.test(lang);
	return code.split(TOKENS).map((part, i) => {
		if (i % 2 === 0) return part;
		if (part.startsWith("//") || part.startsWith("/*") || (hashComments && part.startsWith("#"))) return <span key={i} className="text-mute">{part}</span>;
		if (part.startsWith("#")) return part;
		if (/^["'`]/.test(part)) return <span key={i} className="text-[#e7c79a]">{part}</span>;
		if (/^\d/.test(part)) return <span key={i} className="text-[#a9c7ff]">{part}</span>;
		if (KW.test(part) && part.match(KW)![0] === part) return <span key={i} className="text-[#d6b4ff]">{part}</span>;
		return part;
	});
}

function inline(text: string, key: string): ReactNode[] {
	const out: ReactNode[] = [];
	const re = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*\s][^*]*\*|\[[^\]]+\]\((https?:\/\/[^\s)]+)\))/g;
	let last = 0;
	let m: RegExpExecArray | null;
	let n = 0;
	while ((m = re.exec(text))) {
		if (m.index > last) out.push(text.slice(last, m.index));
		const t = m[0];
		const k = `${key}-${n++}`;
		if (t.startsWith("`")) out.push(<code key={k} className="rounded bg-umbra-2 px-1 py-px font-mono text-[length:calc(12.5px*var(--text,1))]">{t.slice(1, -1)}</code>);
		else if (t.startsWith("**")) out.push(<strong key={k} className="font-semibold">{t.slice(2, -2)}</strong>);
		else if (t.startsWith("*")) out.push(<em key={k}>{t.slice(1, -1)}</em>);
		else {
			const url = m[2];
			out.push(
				<a key={k} href={url} onClick={(e) => (e.preventDefault(), openUrl(url, { newTab: true }))} className="underline decoration-line underline-offset-2 hover:decoration-corona">
					{t.slice(1, t.indexOf("]"))}
				</a>,
			);
		}
		last = m.index + t.length;
	}
	if (last < text.length) out.push(text.slice(last));
	return out;
}

export function Markdown({ text }: { text: string }) {
	const blocks: ReactNode[] = [];
	const lines = text.split("\n");
	for (let i = 0; i < lines.length; ) {
		const line = lines[i];
		const fence = /^```\s*([\w+-]*)/.exec(line);
		if (fence) {
			const body: string[] = [];
			i++;
			while (i < lines.length && !/^```/.test(lines[i])) body.push(lines[i++]);
			i++;
			const code = body.join("\n");
			blocks.push(
				<div key={i} className="group/code relative my-2 overflow-hidden rounded-[calc(10px*var(--corner,1))] bg-void/70 hairline">
					<div className="flex items-center justify-between border-b border-line px-3 py-1 text-[length:calc(11px*var(--text,1))] text-mute">
						<span>{fence[1] || "code"}</span>
						<button onClick={() => navigator.clipboard.writeText(code).then(() => toast("Copied"))} className="hover:text-corona">
							Copy
						</button>
					</div>
					<pre className="overflow-x-auto p-3 font-mono text-[length:calc(12.5px*var(--text,1))] leading-relaxed">
						<code>{highlight(code, fence[1])}</code>
					</pre>
				</div>,
			);
			continue;
		}
		const h = /^(#{1,4})\s+(.*)/.exec(line);
		if (h) {
			blocks.push(<p key={i} className={`mb-1 mt-3 font-semibold ${h[1].length <= 2 ? "text-[length:calc(15px*var(--text,1))]" : "text-[length:calc(14px*var(--text,1))]"}`}>{inline(h[2], `h${i}`)}</p>);
			i++;
			continue;
		}
		if (/^\s*([-*]|\d+\.)\s+/.test(line)) {
			const ordered = /^\s*\d+\./.test(line);
			const items: ReactNode[] = [];
			while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i])) {
				items.push(<li key={i}>{inline(lines[i].replace(/^\s*([-*]|\d+\.)\s+/, ""), `l${i}`)}</li>);
				i++;
			}
			blocks.push(ordered ? <ol key={`o${i}`} className="my-1.5 list-decimal space-y-0.5 pl-5">{items}</ol> : <ul key={`u${i}`} className="my-1.5 list-disc space-y-0.5 pl-5">{items}</ul>);
			continue;
		}
		if (!line.trim()) {
			i++;
			continue;
		}
		const para: string[] = [];
		while (i < lines.length && lines[i].trim() && !/^(```|#{1,4}\s|\s*([-*]|\d+\.)\s)/.test(lines[i])) para.push(lines[i++]);
		blocks.push(<p key={`p${i}`} className="my-1.5">{inline(para.join("\n"), `p${i}`)}</p>);
	}
	return <div className="whitespace-pre-wrap break-words">{blocks}</div>;
}

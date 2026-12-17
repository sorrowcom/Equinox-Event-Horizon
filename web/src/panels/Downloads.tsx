import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, Download, File, FileArchive, FileAudio, FileImage, FileText, FileVideo, RotateCw, X, Link2, Trash2, type LucideIcon } from "lucide-react";
import { Sheet } from "../components/ui/primitives";
import { toast } from "../components/ui/toast";
import { cancelDownload, formatBytes, retryDownload, useDownloads, type Download as DL } from "../lib/downloads";
import { hostOf } from "../lib/url";
import { spring } from "../lib/motion";

export function iconFor(d: DL): LucideIcon {
	const m = d.mime;
	if (m.startsWith("image/")) return FileImage;
	if (m.startsWith("video/")) return FileVideo;
	if (m.startsWith("audio/")) return FileAudio;
	if (/zip|tar|gzip|7z|rar|compressed|x-xz|bzip/.test(m) || /\.(zip|7z|rar|tar|gz|xz|bz2)$/i.test(d.name)) return FileArchive;
	if (m.startsWith("text/") || /pdf|document|sheet|presentation|msword/.test(m)) return FileText;
	return File;
}

export function statusLine(d: DL) {
	const of = d.size ? ` of ${formatBytes(d.size)}` : "";
	switch (d.status) {
		case "active": {
			const left = d.size && d.speed > 0 ? Math.max(1, Math.round((d.size - d.received) / d.speed)) : 0;
			const eta = left ? `, about ${left >= 90 ? `${Math.round(left / 60)} min` : `${left} s`} left` : "";
			return `${formatBytes(d.received)}${of}${d.speed > 0 ? `, ${formatBytes(d.speed)}/s` : ""}${eta}`;
		}
		case "done":
			return `${formatBytes(d.size || d.received)}, saved to your browser's downloads folder`;
		case "failed":
			return `Stopped at ${formatBytes(d.received)}${of}. The connection to the site ended.`;
		case "cancelled":
			return "Cancelled";
		case "interrupted":
			return "Interrupted when Shirasaya was closed or reloaded";
	}
}

function Row({ d }: { d: DL }) {
	const I = iconFor(d);
	const pct = d.size ? Math.min(1, d.received / d.size) : 0;
	const ended = d.status !== "active";
	return (
		<motion.li layout initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 24 }} transition={spring.soft} className="group flex items-center gap-3 px-6 py-3 hover:bg-umbra-2/60">
			<span className={`relative grid size-10 shrink-0 place-items-center rounded-[calc(10px*var(--corner,1))] bg-umbra-2 hairline ${d.status === "done" ? "text-corona" : d.status === "active" ? "text-silver" : "text-mute"}`}>
				<I size={18} strokeWidth={1.6} />
				{d.status === "active" && (
					<svg className="absolute -inset-[3px] -rotate-90" viewBox="0 0 46 46" aria-hidden="true">
						<circle cx="23" cy="23" r="21.5" fill="none" stroke="currentColor" strokeOpacity={0.12} strokeWidth="1.5" />
						{d.size ? (
							<circle cx="23" cy="23" r="21.5" fill="none" stroke="var(--color-corona)" strokeWidth="1.5" strokeLinecap="round" pathLength={1} strokeDasharray={`${pct} 1`} className="transition-[stroke-dasharray] duration-200" />
						) : (
							<circle cx="23" cy="23" r="21.5" fill="none" stroke="var(--color-corona)" strokeWidth="1.5" strokeLinecap="round" pathLength={1} strokeDasharray="0.22 1" className="origin-center animate-spin [animation-duration:1.4s]" />
						)}
					</svg>
				)}
			</span>
			<div className="min-w-0 flex-1">
				<div className={`truncate text-[length:calc(13px*var(--text,1))] ${d.status === "cancelled" || d.status === "interrupted" ? "text-mute line-through decoration-mute/50" : "text-corona"}`} title={d.name}>
					{d.name}
				</div>
				<div className={`mt-0.5 truncate text-[length:calc(11.5px*var(--text,1))] tabular-nums ${d.status === "failed" ? "text-danger" : "text-mute"}`}>
					{statusLine(d)}
					{d.url && <span className="text-mute/70">{` from ${hostOf(d.url)}`}</span>}
				</div>
			</div>
			<div className="flex shrink-0 items-center gap-0.5 opacity-70 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
				{d.status === "active" && <Act icon={X} label={`Cancel ${d.name}`} onClick={() => cancelDownload(d.id)} />}
				{ended && d.status !== "done" && d.url && <Act icon={RotateCw} label={`Retry ${d.name}`} onClick={() => retryDownload(d)} />}
				{d.url && (
					<Act
						icon={Link2}
						label="Copy download link"
						onClick={() => navigator.clipboard.writeText(d.url).then(() => toast("Link copied"), () => toast("Couldn't copy the link. Your browser blocked clipboard access.", { kind: "error" }))}
					/>
				)}
				{ended && <Act icon={Trash2} label={`Remove ${d.name} from the list`} onClick={() => {
					const before = useDownloads.getState().list;
					useDownloads.getState().remove(d.id);
					toast(`Removed ${d.name} from the list. The file stays where it was saved.`, { action: { label: "Undo", run: () => useDownloads.setState({ list: before }) } });
				}} />}
			</div>
		</motion.li>
	);
}

function Act({ icon: I, label, onClick }: { icon: LucideIcon; label: string; onClick: () => void }) {
	return (
		<button onClick={onClick} aria-label={label} title={label} className="grid size-8 place-items-center rounded-[calc(8px*var(--corner,1))] text-silver hover:bg-penumbra hover:text-corona">
			<I size={15} />
		</button>
	);
}

export function DownloadsPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
	const list = useDownloads((s) => s.list);
	const finished = list.some((d) => d.status !== "active");
	return (
		<Sheet
			open={open}
			onClose={onClose}
			title="Downloads"
			icon={Download}
			width={560}
			actions={
				finished ? (
					<button onClick={() => {
						const before = useDownloads.getState().list;
						useDownloads.getState().clearFinished();
						toast("Cleared finished downloads from the list. The files stay where they were saved.", { action: { label: "Undo", run: () => useDownloads.setState({ list: before }) } });
					}} className="h-8 rounded-[var(--radius-sm)] px-2.5 text-[length:calc(12px*var(--text,1))] text-silver hover:bg-umbra-2">
						Clear finished
					</button>
				) : undefined
			}
		>
			{list.length ? (
				<ul className="py-2">
					<AnimatePresence initial={false}>
						{list.map((d) => (
							<Row key={d.id} d={d} />
						))}
					</AnimatePresence>
				</ul>
			) : (
				<div className="px-6 py-14 text-center">
					<Download size={22} className="mx-auto text-mute" strokeWidth={1.5} />
					<p className="mt-3 text-[length:calc(13px*var(--text,1))] text-silver">Files you download from websites show up here.</p>
					<p className="mx-auto mt-1 max-w-[40ch] text-[length:calc(12px*var(--text,1))] text-mute">They're saved to your browser's downloads folder, with their progress followed here.</p>
				</div>
			)}
			<p className="border-t border-line px-6 py-4 text-[length:calc(11.5px*var(--text,1))] leading-relaxed text-mute">
				Files a page builds in its own scripts (for example "export" buttons in web apps) go straight to your browser's downloads and aren't listed here.
			</p>
		</Sheet>
	);
}

/** Shown in a tab that navigated straight to a file, instead of a blank page. */
export function DownloadCard({ d, onBack, onClose, onShowAll }: { d: DL; onBack?: () => void; onClose: () => void; onShowAll: () => void }) {
	const I = iconFor(d);
	const pct = d.size ? Math.min(1, d.received / d.size) : d.status === "done" ? 1 : 0;
	return (
		<motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="absolute inset-0 grid place-items-center bg-void">
			<motion.div initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={spring.soft} className="flex w-[min(420px,88vw)] flex-col items-center text-center">
				<span className="relative grid size-20 place-items-center text-corona">
					<I size={28} strokeWidth={1.4} />
					<svg className="absolute inset-0 -rotate-90" viewBox="0 0 80 80" aria-hidden="true">
						<circle cx="40" cy="40" r="37" fill="none" stroke="currentColor" strokeOpacity={0.1} strokeWidth="2" />
						<circle cx="40" cy="40" r="37" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" pathLength={1} strokeDasharray={d.size || d.status !== "active" ? `${pct} 1` : "0.2 1"} className={d.size || d.status !== "active" ? "transition-[stroke-dasharray] duration-200" : "origin-center animate-spin"} />
					</svg>
				</span>
				<h2 className="mt-5 max-w-full truncate text-[length:calc(15px*var(--text,1))] font-medium text-corona" title={d.name}>
					{d.name}
				</h2>
				<p className={`mt-1 text-[length:calc(12.5px*var(--text,1))] tabular-nums ${d.status === "failed" ? "text-danger" : "text-mute"}`} role="status">
					{statusLine(d)}
				</p>
				<div className="mt-6 flex flex-wrap justify-center gap-2">
					{onBack && (
						<button onClick={onBack} className="flex h-9 items-center gap-1.5 rounded-[calc(10px*var(--corner,1))] px-3.5 text-[length:calc(13px*var(--text,1))] text-silver hairline hover:bg-umbra-2">
							<ArrowLeft size={14} /> Back
						</button>
					)}
					<button onClick={onShowAll} className="h-9 rounded-[calc(10px*var(--corner,1))] px-3.5 text-[length:calc(13px*var(--text,1))] text-silver hairline hover:bg-umbra-2">
						Show all downloads
					</button>
					{d.status === "active" ? (
						<button onClick={() => cancelDownload(d.id)} className="h-9 rounded-[calc(10px*var(--corner,1))] px-3.5 text-[length:calc(13px*var(--text,1))] text-silver hairline hover:bg-umbra-2">
							Cancel
						</button>
					) : (
						<button onClick={onClose} className="h-9 rounded-[calc(10px*var(--corner,1))] bg-corona px-3.5 text-[length:calc(13px*var(--text,1))] font-medium text-void hover:bg-white">
							Close tab
						</button>
					)}
				</div>
			</motion.div>
		</motion.div>
	);
}

/** Toolbar button that appears while downloads are running or recently finished, with an orbiting progress ring. */
export function DownloadsButton({ onClick }: { onClick: () => void }) {
	const list = useDownloads((s) => s.list);
	const active = list.filter((d) => d.status === "active");
	const recent = list.some((d) => d.endedAt && Date.now() - d.endedAt < 10 * 60_000);
	if (!active.length && !recent) return null;
	const total = active.reduce((a, d) => a + d.size, 0);
	const got = active.reduce((a, d) => a + d.received, 0);
	const pct = total ? got / total : 0;
	return (
		<motion.button
			initial={{ scale: 0.4, opacity: 0 }}
			animate={{ scale: 1, opacity: 1 }}
			transition={spring.bouncy}
			onClick={onClick}
			aria-label={active.length ? `Downloads, ${active.length} in progress` : "Downloads"}
			title="Downloads"
			className="relative grid size-9 place-items-center rounded-[calc(10px*var(--corner,1))] text-silver hover:bg-umbra-2 hover:text-corona"
		>
			<Download size={16} />
			{active.length > 0 && (
				<svg className="absolute inset-1 -rotate-90" viewBox="0 0 28 28" aria-hidden="true">
					<circle cx="14" cy="14" r="12.5" fill="none" stroke="currentColor" strokeOpacity={0.15} strokeWidth="1.5" />
					<circle cx="14" cy="14" r="12.5" fill="none" stroke="var(--color-corona)" strokeWidth="1.5" strokeLinecap="round" pathLength={1} strokeDasharray={total ? `${pct} 1` : "0.2 1"} className={total ? "transition-[stroke-dasharray]" : "origin-center animate-spin"} />
				</svg>
			)}
		</motion.button>
	);
}

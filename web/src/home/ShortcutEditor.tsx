// Add / edit a shortcut: name, address, and icon (brand icon, uploaded image, or site default).
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { ImagePlus } from "lucide-react";
import { useStore, type Shortcut } from "../state/store";
import { siteForUrl } from "../lib/sites";
import { SiteIcon } from "../components/ui/SiteIcon";
import { spring } from "../lib/motion";
import { toast } from "../components/ui/toast";

export function ShortcutEditor({ value, onClose, folder }: { value: Shortcut | "new" | null; onClose: () => void; folder?: string }) {
	const add = useStore((s) => s.addShortcut);
	const update = useStore((s) => s.updateShortcut);
	const [title, setTitle] = useState("");
	const [url, setUrl] = useState("");
	const [icon, setIcon] = useState<string | undefined>();
	useEffect(() => {
		if (value && value !== "new") {
			setTitle(value.title);
			setUrl(value.url);
			setIcon(value.icon);
		} else {
			setTitle("");
			setUrl("");
			setIcon(undefined);
		}
	}, [value]);

	const normalized = (() => {
		const u = url.trim();
		if (!u) return "";
		try {
			const parsed = new URL(/^https?:\/\//i.test(u) ? u : `https://${u}`);
			return /^https?:$/.test(parsed.protocol) ? parsed.href : "";
		} catch {
			return "";
		}
	})();
	const autoIcon = normalized ? siteForUrl(normalized)?.icon : undefined;

	const save = () => {
		if (!normalized) return toast("Enter a valid web address", { kind: "error" });
		const finalIcon = icon || autoIcon;
		const name = title.trim() || new URL(normalized).hostname.replace(/^www\./, "");
		if (value === "new") add({ title: name, url: normalized, icon: finalIcon, ...(folder ? { folder } : {}) });
		else if (value) update(value.id, { title: name, url: normalized, icon: finalIcon });
		onClose();
	};

	const upload = (f: File | undefined) => {
		if (!f) return;
		if (f.size > 200_000) return toast("Choose an image under 200 KB", { kind: "error" });
		const r = new FileReader();
		r.onload = () => setIcon(String(r.result));
		r.readAsDataURL(f);
	};

	return (
		<AnimatePresence>
			{value && (
				<motion.div className="fixed inset-0 z-[70] grid place-items-center p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
					<div className="absolute inset-0 bg-void/70 backdrop-blur-[2px]" onClick={onClose} />
					<motion.form
						role="dialog"
						aria-label={value === "new" ? "Add shortcut" : "Edit shortcut"}
						onSubmit={(e) => (e.preventDefault(), save())}
						onKeyDown={(e) => e.key === "Escape" && onClose()}
						initial={{ opacity: 0, y: 14, scale: 0.98 }}
						animate={{ opacity: 1, y: 0, scale: 1, transition: spring.soft }}
						exit={{ opacity: 0, y: 8, scale: 0.98 }}
						className="lg relative w-full max-w-sm rounded-[var(--radius-lg)] border border-line bg-umbra p-5 shadow-2xl"
					>
						<h2 className="text-[length:calc(15px*var(--text,1))] font-medium">{value === "new" ? "Add shortcut" : "Edit shortcut"}</h2>
						<div className="mt-4 flex items-center gap-3">
							<label className="relative grid size-14 shrink-0 cursor-pointer place-items-center rounded-[calc(12px*var(--corner,1))] bg-umbra-2 hairline hover:bg-penumbra" title="Upload icon">
								{icon || autoIcon ? <SiteIcon icon={icon || autoIcon} size={24} /> : <ImagePlus size={18} className="text-mute" />}
								<input type="file" accept="image/png,image/svg+xml,image/jpeg,image/webp,image/x-icon" className="sr-only" onChange={(e) => upload(e.target.files?.[0])} aria-label="Upload icon" />
							</label>
							<div className="flex flex-1 flex-col gap-2">
								<input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Name" aria-label="Name" maxLength={40} className="h-8 rounded-[var(--radius-sm)] bg-umbra-2 px-2.5 text-[length:calc(13px*var(--text,1))] outline-none hairline focus:bg-penumbra" />
								<input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="example.com" aria-label="Address" className="h-8 rounded-[var(--radius-sm)] bg-umbra-2 px-2.5 font-mono text-[length:calc(12.5px*var(--text,1))] outline-none hairline focus:bg-penumbra" />
							</div>
						</div>
						{icon && (
							<button type="button" onClick={() => setIcon(undefined)} className="mt-2 text-[length:calc(12px*var(--text,1))] text-mute hover:text-corona">
								Use default icon
							</button>
						)}
						<div className="mt-5 flex justify-end gap-2">
							<button type="button" onClick={onClose} className="h-8 rounded-[var(--radius-sm)] px-3 text-[length:calc(13px*var(--text,1))] text-silver hover:bg-umbra-2">
								Cancel
							</button>
							<button type="submit" className="h-8 rounded-[var(--radius-sm)] bg-corona px-3.5 text-[length:calc(13px*var(--text,1))] font-medium text-void hover:bg-white">
								{value === "new" ? "Add shortcut" : "Save shortcut"}
							</button>
						</div>
					</motion.form>
				</motion.div>
			)}
		</AnimatePresence>
	);
}

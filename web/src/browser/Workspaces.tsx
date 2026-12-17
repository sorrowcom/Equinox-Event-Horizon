// Workspaces: separate sets of tabs, each with a name, icon and colour, and optionally its own
// session-only cookie jar. The switcher is a small pill in the tab bar; managing lives in a panel.
import { AnimatePresence, motion } from "motion/react";
import { withUndo } from "../lib/undo";
import { useState } from "react";
import { Briefcase, BookOpen, Gamepad2, Music, Orbit, Layers, Code2, Film, Plus, Trash2, Download, Upload, Check, Cookie, Rows3, Camera, type LucideIcon } from "lucide-react";
import { useStore, tabsIn, type Workspace } from "../state/store";
import { Sheet, Switch, openMenu } from "../components/ui/primitives";
import { spring } from "../lib/motion";
import { downloadFile } from "../lib/io";
import { toast } from "../components/ui/toast";
import { HOME } from "../lib/url";

export const WS_ICONS: Record<string, LucideIcon> = { orbit: Orbit, layers: Layers, briefcase: Briefcase, book: BookOpen, game: Gamepad2, music: Music, code: Code2, film: Film };
const COLORS = ["#c9ccd4", "#7f9cff", "#5fe0b8", "#f2c48d", "#a99ae8", "#ff8f7a", "#6fc3ff", "#f0a6ca"];

export function WsIcon({ ws, size = 13 }: { ws: Workspace; size?: number }) {
	const I = WS_ICONS[ws.icon] || Layers;
	return <I size={size} style={{ color: ws.color }} strokeWidth={1.9} />;
}

/** Shown in the tab bar once there is more than one workspace (or always in vertical tabs). */
export function WorkspaceSwitcher() {
	const workspaces = useStore((s) => s.workspaces);
	const activeId = useStore((s) => s.activeWorkspace);
	const active = workspaces.find((w) => w.id === activeId) || workspaces[0];
	if (workspaces.length < 2) return null;
	return (
		<motion.button
			layout
			onClick={(e) => {
				const r = e.currentTarget.getBoundingClientRect();
				const s = useStore.getState();
				openMenu({ clientX: r.left, clientY: r.bottom + 6 }, [
					{ heading: "Workspaces" },
					...s.workspaces.map((w) => ({
						label: w.name,
						icon: w.id === s.activeWorkspace ? Check : WS_ICONS[w.icon] || Layers,
						onSelect: () => s.switchWorkspace(w.id),
					})),
					{ divider: true },
					{ label: "New workspace", icon: Plus, onSelect: () => s.switchWorkspace(s.createWorkspace()) },
					{ label: "Manage workspaces", icon: Rows3, onSelect: () => s.setUI({ panel: "workspaces" }) },
				]);
			}}
			whileTap={{ scale: 0.94 }}
			transition={spring.snappy}
			className="mr-1.5 flex h-8 shrink-0 items-center gap-1.5 rounded-[calc(9px*var(--corner,1))] px-2 text-[length:calc(12.5px*var(--text,1))] text-silver transition-colors hover:bg-umbra-2 hover:text-corona"
			aria-label={`Workspace: ${active.name}. Switch workspace`}
		>
			<AnimatePresence mode="popLayout" initial={false}>
				<motion.span key={active.id} initial={{ opacity: 0, y: 8, scale: 0.7 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8, scale: 0.7 }} transition={spring.bouncy} className="flex items-center gap-1.5">
					<WsIcon ws={active} />
					<span className="hidden max-w-[110px] truncate md:inline">{active.name}</span>
				</motion.span>
			</AnimatePresence>
		</motion.button>
	);
}

type WsFile = { equinoxWorkspace: 1; name: string; icon: string; color: string; isolated: boolean; tabs: { url: string; title: string }[] };

function parseWorkspaceFile(text: string): WsFile {
	if (text.length > 256 * 1024) throw new Error("That file is too large to be a workspace export.");
	const d = JSON.parse(text);
	if (!d || d.equinoxWorkspace !== 1 || !Array.isArray(d.tabs)) throw new Error("That isn't a Shirasaya workspace file.");
	const tabs = d.tabs
		.filter((t: unknown): t is { url: string; title?: string } => !!t && typeof (t as { url: unknown }).url === "string" && /^https?:\/\//.test((t as { url: string }).url))
		.slice(0, 100)
		.map((t: { url: string; title?: string }) => ({ url: t.url.slice(0, 4000), title: String(t.title || t.url).slice(0, 200) }));
	return {
		equinoxWorkspace: 1,
		name: String(d.name || "Imported").slice(0, 40),
		icon: typeof d.icon === "string" && d.icon in WS_ICONS ? d.icon : "layers",
		color: typeof d.color === "string" && /^#[0-9a-f]{6}$/i.test(d.color) ? d.color : COLORS[1],
		isolated: d.isolated === true,
		tabs,
	};
}

function WorkspaceRow({ ws, count, active }: { ws: Workspace; count: number; active: boolean }) {
	const s = useStore.getState();
	const many = useStore((st) => st.workspaces.length > 1);
	const exportWs = () => {
		const tabs = tabsIn(useStore.getState().tabs, ws.id)
			.filter((t) => t.url !== HOME && !t.private)
			.map((t) => ({ url: t.url, title: t.title }));
		const file: WsFile = { equinoxWorkspace: 1, name: ws.name, icon: ws.icon, color: ws.color, isolated: ws.isolated, tabs };
		downloadFile(`equinox-workspace-${ws.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.json`, JSON.stringify(file, null, 2), "application/json");
	};
	return (
		<motion.li layout transition={spring.layout} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -20 }} className="rounded-[var(--radius-md)] bg-umbra-2/60 p-3 hairline">
			<div className="flex items-center gap-2.5">
				<span className="grid size-9 shrink-0 place-items-center rounded-[calc(10px*var(--corner,1))] bg-penumbra">
					<WsIcon ws={ws} size={16} />
				</span>
				<input
					value={ws.name}
					maxLength={40}
					onChange={(e) => s.updateWorkspace(ws.id, { name: e.target.value })}
					aria-label="Workspace name"
					className="min-w-0 flex-1 rounded-[calc(6px*var(--corner,1))] bg-transparent px-1.5 py-1 text-[length:calc(14px*var(--text,1))] font-medium outline-none hover:bg-penumbra/60 focus:bg-penumbra"
				/>
				<span className="text-[length:calc(12px*var(--text,1))] tabular-nums text-mute">{count} {count === 1 ? "tab" : "tabs"}</span>
				{active ? (
					<span className="rounded-full bg-penumbra px-2 py-0.5 text-[length:calc(11.5px*var(--text,1))] text-silver">Current</span>
				) : (
					<button onClick={() => s.switchWorkspace(ws.id)} className="rounded-[calc(6px*var(--corner,1))] px-2 py-1 text-[length:calc(12.5px*var(--text,1))] text-corona hover:bg-penumbra">
						Switch
					</button>
				)}
			</div>
			<div className="mt-3 flex flex-wrap items-center gap-1.5">
				{Object.keys(WS_ICONS).map((k) => {
					const I = WS_ICONS[k];
					return (
						<button key={k} onClick={() => s.updateWorkspace(ws.id, { icon: k })} aria-label={`Icon ${k}`} aria-pressed={ws.icon === k} className={`grid size-7 place-items-center rounded-[calc(7px*var(--corner,1))] transition-colors ${ws.icon === k ? "bg-penumbra text-corona" : "text-mute hover:text-silver"}`}>
							<I size={14} />
						</button>
					);
				})}
				<span className="mx-1 h-4 w-px bg-line" />
				{COLORS.map((c) => (
					<button key={c} onClick={() => s.updateWorkspace(ws.id, { color: c })} aria-label={`Colour ${c}`} aria-pressed={ws.color === c} className="grid size-6 place-items-center rounded-full">
						<span className={`size-3.5 rounded-full transition-transform ${ws.color === c ? "scale-125 ring-2 ring-corona/60 ring-offset-2 ring-offset-umbra-2" : ""}`} style={{ background: c }} />
					</button>
				))}
			</div>
			<div className="mt-3 flex flex-wrap items-center gap-3 border-t border-line/70 pt-3">
				<label className="flex flex-1 items-start gap-2.5 text-[length:calc(12.5px*var(--text,1))] text-silver">
					<Switch checked={ws.isolated} onChange={(v) => s.updateWorkspace(ws.id, { isolated: v })} label="Separate cookies" />
					<span>
						<span className="flex items-center gap-1.5 text-corona">
							<Cookie size={12} /> Separate cookies
						</span>
						<span className="block text-mute">Sign-ins here don't carry over to other workspaces. These cookies last until Shirasaya reloads. Site storage is still shared. Applies to tabs opened after you switch it.</span>
					</span>
				</label>
				<button onClick={exportWs} className="flex items-center gap-1.5 rounded-[calc(6px*var(--corner,1))] px-2 py-1 text-[length:calc(12.5px*var(--text,1))] text-silver hover:bg-penumbra hover:text-corona">
					<Download size={13} /> Export
				</button>
				{many && (
					<button
						onClick={() => {
							withUndo(["workspaces", "tabs", "activeWorkspace", "activeId", "split"], () => s.removeWorkspace(ws.id), `Deleted ${ws.name}${count ? ` and closed its ${count} tab${count === 1 ? "" : "s"}` : ""}`);
						}}
						className="flex items-center gap-1.5 rounded-[calc(6px*var(--corner,1))] px-2 py-1 text-[length:calc(12.5px*var(--text,1))] text-danger hover:bg-danger/10"
					>
						<Trash2 size={13} /> Delete
					</button>
				)}
			</div>
		</motion.li>
	);
}

export function WorkspacesPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
	const workspaces = useStore((s) => s.workspaces);
	const tabs = useStore((s) => s.tabs);
	const active = useStore((s) => s.activeWorkspace);
	const [busy, setBusy] = useState(false);
	const importWs = async () => {
		const input = document.createElement("input");
		input.type = "file";
		input.accept = "application/json,.json";
		input.onchange = async () => {
			const f = input.files?.[0];
			if (!f) return;
			setBusy(true);
			try {
				const d = parseWorkspaceFile(await f.text());
				const s = useStore.getState();
				const id = s.createWorkspace({ name: d.name, icon: d.icon, color: d.color, isolated: d.isolated });
				s.switchWorkspace(id);
				for (const t of d.tabs) useStore.getState().newTab(t.url, { background: true });
				toast(`Imported ${d.name} with ${d.tabs.length} tabs`, { kind: "success" });
			} catch (e) {
				toast(e instanceof SyntaxError ? "That file isn't valid JSON." : (e as Error).message, { kind: "error" });
			} finally {
				setBusy(false);
			}
		};
		input.click();
	};
	return (
		<Sheet
			open={open}
			onClose={onClose}
			title="Workspaces"
			icon={Rows3}
			width={620}
			actions={
				<button disabled={busy} onClick={importWs} className="mr-1 flex items-center gap-1.5 rounded-[calc(6px*var(--corner,1))] px-2 py-1 text-[length:calc(12.5px*var(--text,1))] text-silver hover:bg-penumbra hover:text-corona">
					<Upload size={13} /> Import
				</button>
			}
		>
			<div className="p-4">
				<p className="mb-3 text-[length:calc(12.5px*var(--text,1))] leading-relaxed text-mute">Each workspace keeps its own tabs. Switch with Alt+Shift+Left and Right, or from the pill in the tab bar.</p>
				<ul className="flex flex-col gap-2.5">
					<AnimatePresence initial={false}>
						{workspaces.map((w) => (
							<WorkspaceRow key={w.id} ws={w} active={w.id === active} count={tabs.filter((t) => t.workspaceId === w.id && t.url !== HOME).length} />
						))}
					</AnimatePresence>
				</ul>
				<motion.button whileTap={{ scale: 0.97 }} onClick={() => useStore.getState().createWorkspace()} className="mt-3 flex w-full items-center justify-center gap-2 rounded-[var(--radius-md)] border border-dashed border-line py-3 text-[length:calc(13px*var(--text,1))] text-silver transition-colors hover:border-mute hover:text-corona">
					<Plus size={14} /> New workspace
				</motion.button>
				<Snapshots />
			</div>
		</Sheet>
	);
}

function Snapshots() {
	const snaps = useStore((s) => s.snapshots);
	return (
		<section className="mt-6">
			<div className="mb-2 flex items-center justify-between">
				<h3 className="text-[length:calc(12.5px*var(--text,1))] font-medium text-silver">Snapshots</h3>
				<button onClick={() => (useStore.getState().saveSnapshot(new Date().toLocaleString()), toast("Saved this workspace's tabs as a snapshot", { kind: "success" }))} className="flex items-center gap-1.5 rounded-[calc(6px*var(--corner,1))] px-2 py-1 text-[length:calc(12.5px*var(--text,1))] text-silver hover:bg-penumbra hover:text-corona">
					<Camera size={13} /> Save current tabs
				</button>
			</div>
			{snaps.length === 0 ? (
				<p className="text-[length:calc(12.5px*var(--text,1))] text-mute">A snapshot saves the open tabs of a workspace so you can bring them back later. Private tabs are never included.</p>
			) : (
				<ul className="flex flex-col gap-1">
					{snaps.map((sn) => (
						<li key={sn.id} className="flex items-center gap-2 rounded-[calc(8px*var(--corner,1))] px-2 py-1.5 text-[length:calc(12.5px*var(--text,1))] hover:bg-umbra-2">
							<span className="min-w-0 flex-1 truncate text-corona">{sn.name}</span>
							<span className="text-mute">{sn.tabs.length} tabs</span>
							<button onClick={() => (useStore.getState().restoreSnapshot(sn.id), toast(`Opened ${sn.tabs.length} tabs from ${sn.name}`))} className="rounded-[calc(6px*var(--corner,1))] px-2 py-0.5 text-corona hover:bg-penumbra">
								Open
							</button>
							<button aria-label={`Delete snapshot ${sn.name}`} onClick={() => withUndo(["snapshots"], () => useStore.getState().removeSnapshot(sn.id), `Deleted ${sn.name}`)} className="grid size-6 place-items-center rounded-[calc(6px*var(--corner,1))] text-mute hover:bg-danger/10 hover:text-danger">
								<Trash2 size={12} />
							</button>
						</li>
					))}
				</ul>
			)}
		</section>
	);
}

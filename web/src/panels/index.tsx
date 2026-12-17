import { lazy } from "react";
import type { Panel } from "../state/store";
import { BookmarksPanel, DirectoryPanel, HelpPanel, HistoryPanel } from "./Panels";
import { DownloadsPanel } from "./Downloads";
import { WorkspacesPanel } from "../browser/Workspaces";

const Workshop = lazy(() => import("./Workshop"));
const PrivacyCenter = lazy(() => import("./PrivacyCenter"));
const WhatsNew = lazy(() => import("./WhatsNew"));
const ServerDashboard = lazy(() => import("./ServerDashboard"));
const SingularityStudio = lazy(() => import("./SingularityStudio"));
const Assistant = lazy(() => import("./Assistant"));
const Tools = lazy(() => import("./Tools"));

export default function Panels({ panel, onClose }: { panel: Panel; onClose: () => void }) {
	return (
		<>
			<HistoryPanel open={panel === "history"} onClose={onClose} />
			<BookmarksPanel open={panel === "bookmarks"} onClose={onClose} />
			<DirectoryPanel open={panel === "directory"} onClose={onClose} />
			<DownloadsPanel open={panel === "downloads"} onClose={onClose} />
			<HelpPanel open={panel === "help"} onClose={onClose} />
			<WorkspacesPanel open={panel === "workspaces"} onClose={onClose} />
			<Workshop open={panel === "themes" || panel === "wallpapers"} tab={panel === "wallpapers" ? "wallpapers" : "themes"} onClose={onClose} />
			<PrivacyCenter open={panel === "privacy"} onClose={onClose} />
			<WhatsNew open={panel === "whatsnew"} onClose={onClose} />
			<ServerDashboard open={panel === "server"} onClose={onClose} />
			<SingularityStudio open={panel === "studio"} onClose={onClose} />
			<Assistant open={panel === "ai"} onClose={onClose} />
			<Tools open={panel === "tools"} onClose={onClose} />
		</>
	);
}

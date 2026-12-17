// Import / export: Netscape bookmark HTML (what every browser exports) and settings JSON.
import { uid, type Bookmark } from "../state/store";

export function downloadFile(name: string, content: string | Blob, type: string) {
	const url = URL.createObjectURL(new Blob([content], { type }));
	const a = Object.assign(document.createElement("a"), { href: url, download: name });
	a.click();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function exportBookmarksHtml(list: Bookmark[]) {
	const folders = [...new Set(list.map((b) => b.folder))];
	const body = folders
		.map((f) => {
			const items = list
				.filter((b) => b.folder === f)
				.map((b) => `        <DT><A HREF="${esc(b.url)}" ADD_DATE="${Math.floor(b.createdAt / 1000)}">${esc(b.title)}</A>`)
				.join("\n");
			return `    <DT><H3>${esc(f)}</H3>\n    <DL><p>\n${items}\n    </DL><p>`;
		})
		.join("\n");
	return `<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">\n<TITLE>Bookmarks</TITLE>\n<H1>Bookmarks</H1>\n<DL><p>\n${body}\n</DL><p>\n`;
}

/** Parses a browser bookmark export. DOMParser never executes scripts, so untrusted files are safe. */
export function parseBookmarksHtml(html: string): Bookmark[] {
	const doc = new DOMParser().parseFromString(html, "text/html");
	const out: Bookmark[] = [];
	doc.querySelectorAll("a[href]").forEach((a) => {
		const href = a.getAttribute("href") || "";
		if (!/^https?:\/\//i.test(href)) return;
		// The nearest preceding <H3> in the enclosing <DL> names the folder.
		const dl = a.closest("dl");
		const h3 = dl?.previousElementSibling?.tagName === "H3" ? dl.previousElementSibling : dl?.parentElement?.querySelector(":scope > h3");
		out.push({ id: uid(), url: href, title: (a.textContent || href).trim().slice(0, 200), folder: (h3?.textContent || "Imported").trim().slice(0, 60), createdAt: Number(a.getAttribute("add_date")) * 1000 || Date.now() });
	});
	return out;
}

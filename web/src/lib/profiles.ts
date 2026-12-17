// Profiles: separate sets of Shirasaya data in one browser. Each profile keeps its own settings,
// tabs, history, bookmarks, shortcuts, widgets, AI chats and backups under its own storage keys.
// The first profile ("Main") uses the original keys, so data from before profiles existed is its.
// Site cookies and sign-ins, saved wallpapers and the downloads list are shared by every profile.
// Switching reloads the page, so each store opens its own profile's keys from the start.

export type Profile = { id: string; name: string };
type Registry = { active: string; list: Profile[] };

const KEY = "shirasaya:profiles";
const MAIN: Profile = { id: "main", name: "Main" };

function read(): Registry {
	try {
		const r = JSON.parse(localStorage.getItem(KEY) || "null") as Registry | null;
		if (r && Array.isArray(r.list) && r.list.some((p) => p.id === "main") && r.list.some((p) => p.id === r.active)) return r;
	} catch {
		/* fall through to the default */
	}
	return { active: "main", list: [MAIN] };
}

const write = (r: Registry) => localStorage.setItem(KEY, JSON.stringify(r));

/** The profile this page opened with. Fixed until the next reload. */
export const ACTIVE_PROFILE = read().active;

/** The storage key for `base` in the active profile. */
export const profileKey = (base: string) => (ACTIVE_PROFILE === "main" ? base : `${base}@${ACTIVE_PROFILE}`);

export function listProfiles() {
	return read();
}

export function switchProfile(id: string) {
	const r = read();
	if (!r.list.some((p) => p.id === id) || id === ACTIVE_PROFILE) return;
	write({ ...r, active: id });
	location.reload();
}

export function createProfile(name: string) {
	const r = read();
	const clean = name.trim().slice(0, 32) || `Profile ${r.list.length + 1}`;
	if (r.list.length >= 12) throw new Error("You can have up to 12 profiles. Delete one first.");
	if (r.list.some((p) => p.name.toLowerCase() === clean.toLowerCase())) throw new Error(`There's already a profile called ${clean}.`);
	const p = { id: Math.random().toString(36).slice(2, 10), name: clean };
	write({ ...r, list: [...r.list, p] });
	return p;
}

export function renameProfile(id: string, name: string) {
	const r = read();
	const clean = name.trim().slice(0, 32);
	if (!clean) return;
	write({ ...r, list: r.list.map((p) => (p.id === id ? { ...p, name: clean } : p)) });
}

/** Deletes a profile and everything it stored. The Main profile and the open profile can't be deleted. */
export function deleteProfile(id: string) {
	if (id === "main" || id === ACTIVE_PROFILE) throw new Error("Switch to another profile before deleting this one.");
	const r = read();
	write({ ...r, list: r.list.filter((p) => p.id !== id) });
	for (const k of Object.keys(localStorage)) if (k.endsWith(`@${id}`) || k.includes(`@${id}:`)) localStorage.removeItem(k);
}

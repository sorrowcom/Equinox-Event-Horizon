// The website directory. `compat` records the result of the automated compatibility run
// (tests/compat.spec.ts, see COMPATIBILITY.md); "untested" means no result has been recorded.
import compat from "../data/compat.json" with { type: "json" };

export type Category = "entertainment" | "social" | "gaming" | "music" | "productivity" | "development" | "utilities" | "search";
export type Compat = "works" | "partial" | "blocked" | "untested";

export type Site = {
	id: string;
	name: string;
	url: string;
	icon: string; // simple-icons key or "/brand/<file>"
	category: Category;
	quick?: boolean; // in the default quick-access grid
};

export const CATEGORIES: { id: Category; name: string }[] = [
	{ id: "entertainment", name: "Entertainment" },
	{ id: "social", name: "Social" },
	{ id: "gaming", name: "Gaming" },
	{ id: "music", name: "Music" },
	{ id: "productivity", name: "Productivity" },
	{ id: "development", name: "Development" },
	{ id: "utilities", name: "Utilities" },
	{ id: "search", name: "Search & reference" },
];

export const SITES: Site[] = [
	{ id: "youtube", name: "YouTube", url: "https://www.youtube.com", icon: "siYoutube", category: "entertainment" },
	{ id: "tiktok", name: "TikTok", url: "https://www.tiktok.com", icon: "siTiktok", category: "social" },
	{ id: "twitch", name: "Twitch", url: "https://www.twitch.tv", icon: "siTwitch", category: "entertainment" },
	{ id: "discord", name: "Discord", url: "https://discord.com/app", icon: "siDiscord", category: "social" },
	{ id: "spotify", name: "Spotify", url: "https://open.spotify.com", icon: "siSpotify", category: "music" },
	{ id: "reddit", name: "Reddit", url: "https://www.reddit.com", icon: "siReddit", category: "social" },
	{ id: "instagram", name: "Instagram", url: "https://www.instagram.com", icon: "siInstagram", category: "social" },
	{ id: "x", name: "X", url: "https://x.com", icon: "siX", category: "social" },
	{ id: "netflix", name: "Netflix", url: "https://www.netflix.com", icon: "siNetflix", category: "entertainment" },
	{ id: "pinterest", name: "Pinterest", url: "https://www.pinterest.com", icon: "siPinterest", category: "social" },
	{ id: "soundcloud", name: "SoundCloud", url: "https://soundcloud.com", icon: "siSoundcloud", category: "music" },
	{ id: "github", name: "GitHub", url: "https://github.com", icon: "siGithub", category: "development", quick: true },
	{ id: "google", name: "Google", url: "https://www.google.com", icon: "siGoogle", category: "search" },
	{ id: "chatgpt", name: "ChatGPT", url: "https://chatgpt.com", icon: "/brand/chatgpt.svg", category: "productivity" },
	{ id: "wikipedia", name: "Wikipedia", url: "https://en.wikipedia.org", icon: "siWikipedia", category: "search", quick: true },
	{ id: "steam", name: "Steam", url: "https://store.steampowered.com", icon: "siSteam", category: "gaming" },
	{ id: "roblox", name: "Roblox", url: "https://www.roblox.com", icon: "siRoblox", category: "gaming" },
	{ id: "chess", name: "Chess.com", url: "https://www.chess.com", icon: "siChessdotcom", category: "gaming" },
	{ id: "crunchyroll", name: "Crunchyroll", url: "https://www.crunchyroll.com", icon: "siCrunchyroll", category: "entertainment" },
	{ id: "amazon", name: "Amazon", url: "https://www.amazon.com", icon: "/brand/amazon.ico", category: "utilities" },
	{ id: "kick", name: "Kick", url: "https://kick.com", icon: "siKick", category: "entertainment" },
	{ id: "vimeo", name: "Vimeo", url: "https://vimeo.com", icon: "siVimeo", category: "entertainment" },
	{ id: "gitlab", name: "GitLab", url: "https://gitlab.com", icon: "siGitlab", category: "development" },
	{ id: "telegram", name: "Telegram", url: "https://web.telegram.org", icon: "siTelegram", category: "social" },
	{ id: "canva", name: "Canva", url: "https://www.canva.com", icon: "/brand/canva.ico", category: "productivity" },
	{ id: "photopea", name: "Photopea", url: "https://www.photopea.com", icon: "siPhotopea", category: "productivity" },
	{ id: "bandcamp", name: "Bandcamp", url: "https://bandcamp.com", icon: "siBandcamp", category: "music" },
	{ id: "applemusic", name: "Apple Music", url: "https://music.apple.com", icon: "siApplemusic", category: "music" },
	// Extended directory
	{ id: "duckduckgo", name: "DuckDuckGo", url: "https://duckduckgo.com", icon: "siDuckduckgo", category: "search" },
	{ id: "brave", name: "Brave Search", url: "https://search.brave.com", icon: "siBrave", category: "search" },
	{ id: "archive", name: "Internet Archive", url: "https://archive.org", icon: "siInternetarchive", category: "search" },
	{ id: "imdb", name: "IMDb", url: "https://www.imdb.com", icon: "siImdb", category: "entertainment" },
	{ id: "dailymotion", name: "Dailymotion", url: "https://www.dailymotion.com", icon: "siDailymotion", category: "entertainment" },
	{ id: "bluesky", name: "Bluesky", url: "https://bsky.app", icon: "siBluesky", category: "social" },
	{ id: "tumblr", name: "Tumblr", url: "https://www.tumblr.com", icon: "siTumblr", category: "social" },
	{ id: "threads", name: "Threads", url: "https://www.threads.net", icon: "siThreads", category: "social" },
	{ id: "lichess", name: "Lichess", url: "https://lichess.org", icon: "siLichess", category: "gaming" },
	{ id: "itch", name: "itch.io", url: "https://itch.io", icon: "siItchdotio", category: "gaming" },
	{ id: "newgrounds", name: "Newgrounds", url: "https://www.newgrounds.com", icon: "siNewgrounds", category: "gaming" },
	{ id: "epic", name: "Epic Games", url: "https://store.epicgames.com", icon: "siEpicgames", category: "gaming" },
	{ id: "deezer", name: "Deezer", url: "https://www.deezer.com", icon: "siDeezer", category: "music" },
	{ id: "lastfm", name: "Last.fm", url: "https://www.last.fm", icon: "siLastdotfm", category: "music" },
	{ id: "genius", name: "Genius", url: "https://genius.com", icon: "siGenius", category: "music" },
	{ id: "notion", name: "Notion", url: "https://www.notion.so", icon: "siNotion", category: "productivity" },
	{ id: "figma", name: "Figma", url: "https://www.figma.com", icon: "siFigma", category: "productivity" },
	{ id: "excalidraw", name: "Excalidraw", url: "https://excalidraw.com", icon: "siExcalidraw", category: "productivity" },
	{ id: "trello", name: "Trello", url: "https://trello.com", icon: "siTrello", category: "productivity" },
	{ id: "duolingo", name: "Duolingo", url: "https://www.duolingo.com", icon: "siDuolingo", category: "productivity" },
	{ id: "khan", name: "Khan Academy", url: "https://www.khanacademy.org", icon: "siKhanacademy", category: "productivity" },
	{ id: "stackoverflow", name: "Stack Overflow", url: "https://stackoverflow.com", icon: "siStackoverflow", category: "development" },
	{ id: "mdn", name: "MDN", url: "https://developer.mozilla.org", icon: "siMdnwebdocs", category: "development", quick: true },
	{ id: "npm", name: "npm", url: "https://www.npmjs.com", icon: "siNpm", category: "development" },
	{ id: "hn", name: "Hacker News", url: "https://news.ycombinator.com", icon: "siYcombinator", category: "development", quick: true },
	{ id: "python", name: "Python", url: "https://www.python.org", icon: "siPython", category: "development", quick: true },
	{ id: "replit", name: "Replit", url: "https://replit.com", icon: "siReplit", category: "development" },
	{ id: "codesandbox", name: "CodeSandbox", url: "https://codesandbox.io", icon: "siCodesandbox", category: "development" },
	{ id: "w3schools", name: "W3Schools", url: "https://www.w3schools.com", icon: "siW3schools", category: "development" },
	{ id: "translate", name: "Google Translate", url: "https://translate.google.com", icon: "siGoogletranslate", category: "utilities" },
	{ id: "deepl", name: "DeepL", url: "https://www.deepl.com/translator", icon: "siDeepl", category: "utilities" },
	{ id: "osm", name: "OpenStreetMap", url: "https://www.openstreetmap.org", icon: "siOpenstreetmap", category: "utilities" },
	{ id: "speedtest", name: "Speedtest", url: "https://www.speedtest.net", icon: "siSpeedtest", category: "utilities" },
	{ id: "wolfram", name: "Wolfram Alpha", url: "https://www.wolframalpha.com", icon: "siWolframmathematica", category: "utilities" },
];

type CompatEntry = { status: Compat; note?: string; testedAt?: string };
const results = compat as Record<string, CompatEntry>;

/** The "Popular" collection on the home page, in display order. */
export const POPULAR = ["youtube", "tiktok", "twitch", "discord", "spotify", "reddit", "instagram", "x", "netflix", "kick", "soundcloud", "github", "chatgpt", "roblox", "steam", "crunchyroll", "pinterest", "google", "canva", "photopea", "wikipedia", "vimeo", "applemusic", "bandcamp"];
/** Default quick access, in display order. */
export const DEFAULT_QUICK = ["youtube", "tiktok", "discord", "twitch", "spotify", "chess", "reddit", "github"];

export function compatOf(id: string): CompatEntry {
	return results[id] || { status: "untested" };
}

export function siteForUrl(url: string): Site | undefined {
	try {
		const host = new URL(url).hostname.replace(/^www\./, "");
		return SITES.find((s) => {
			const h = new URL(s.url).hostname.replace(/^www\./, "");
			return host === h || host.endsWith("." + h);
		});
	} catch {
		return undefined;
	}
}

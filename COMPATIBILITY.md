# Website compatibility

Shirasaya shows a badge next to directory sites and in the toolbar. That badge comes from
`web/src/data/compat.json`, which is produced by an automated test run plus a manual review of its
screenshots. This page explains what the labels mean, how they were measured and where the
measurements fall short.

## What the labels mean

| Label | Meaning |
| --- | --- |
| **Loads** | The page finished loading through the proxy and rendered real content within 10 seconds. Unless the note says otherwise, signing in, media playback and deeper interaction were **not** checked. |
| **Partial** | The page loaded, but something visible was wrong: missing styles, a puzzle check, a blank page in some runs, or search that failed. |
| **Doesn't work** | Blank page, an error such as 403, or a bot check that covers the page. |
| **Not tested** | No result recorded. Custom shortcuts are always in this state. |

## How it was tested

- Run on 2026-12-16 (UTC), on Windows 11. The server was on localhost and the relay egressed from a residential connection.
- Browser: Playwright's headless Chromium 160. Each site got a fresh browser context: no cookies and no sign-in.
- Each site was opened by typing its URL into the Shirasaya address bar. The page loaded through Scramjet and the Wisp relay, exactly as a user's page would.
- After the frame's load event, the runner waited 10 seconds. It then read the page title and visible text, and saved a screenshot.
- Every screenshot was reviewed by eye. Corrections live in `tests/compat-overrides.json`, so each change from the automated verdict is visible in version control.

### Deeper checks (`tests/e2e/compat-deep.spec.ts`)

| Check | Result |
| --- | --- |
| YouTube search | Pass: 8 video results rendered |
| YouTube video playback | Pass: 12.1 s (later 11.8 s) of playback in 12 s |
| Twitch live player | Pass: 5.5 s of playback |
| Reddit subreddit | Pass: posts rendered |
| Wikipedia search | Pass |
| Startpage search | Pass: relevant results |
| Bing search | Results rendered (screenshot reviewed) |
| Google search | Fail: Google's "unusual traffic" check |
| DuckDuckGo search | Fail: DuckDuckGo error page 418 |
| Brave Search | Fail: HTTP 500 page |

Because of these results, **Startpage is the default search engine.** You can change it in
Settings → Browsing.

## Known limits of these results

- **Headless browser.** The test browser identifies itself as `HeadlessChrome`. Some bot checks
  (IMDb, itch.io, Genius, Vimeo, and probably the DuckDuckGo 418) may be reacting to that rather
  than to the proxy. Results in a normal browser are **untested**. They may be better, but they
  have not been measured.
- **The relay's IP address matters.** Sites judge the server's IP address, not yours. A hosted
  deployment on a datacenter IP will likely see more bot checks than these localhost runs did.
- **Results change.** Sites change their front ends and bot defences often, so treat the date
  above as the expiry date.
- **Flaky sites.** Figma and Lichess rendered in one run and were blank in another. Both are
  marked Partial.
- **Not covered:** signing in, payments, DRM video (Netflix playback is not expected to work),
  WebRTC calls, file uploads and downloads, and pop-up OAuth flows.

## Re-running

```powershell
npm run build
npx playwright test compat.spec --project=compat --workers=3
npx playwright test compat-deep --project=compat
node scripts/compat-merge.js
```

Raw results and screenshots are written to `compat-results/` (git-ignored). Review the
screenshots, record any corrections in `tests/compat-overrides.json`, and run the merge again.

## Current results

Sorted by label. The notes are copied from `web/src/data/compat.json`.

<!-- compat-table -->

| Site | Label | Note |
| --- | --- | --- |
| Amazon | Loads | Loaded and rendered; sign-in, playback and interaction not checked |
| Apple Music | Loads | Loaded and rendered; sign-in, playback and interaction not checked |
| Bandcamp | Loads | Loaded and rendered; sign-in, playback and interaction not checked |
| Bluesky | Loads | Loaded and rendered; sign-in, playback and interaction not checked |
| Canva | Loads | Loaded and rendered; sign-in, playback and interaction not checked |
| ChatGPT | Loads | Loaded and rendered; sign-in, playback and interaction not checked |
| CodeSandbox | Loads | Loaded and rendered; sign-in, playback and interaction not checked |
| Crunchyroll | Loads | Loaded and rendered; sign-in, playback and interaction not checked |
| Dailymotion | Loads | Loaded and rendered; sign-in, playback and interaction not checked |
| DeepL | Loads | Loaded and rendered; sign-in, playback and interaction not checked |
| Deezer | Loads | Loaded and rendered; sign-in, playback and interaction not checked |
| Discord | Loads | Login page renders; signing in not checked |
| Duolingo | Loads | Loaded and rendered; sign-in, playback and interaction not checked |
| Epic Games | Loads | Loaded and rendered; sign-in, playback and interaction not checked |
| Excalidraw | Loads | Loaded and rendered; sign-in, playback and interaction not checked |
| GitHub | Loads | Loaded and rendered; sign-in, playback and interaction not checked |
| GitLab | Loads | Loaded and rendered; sign-in, playback and interaction not checked |
| Google Translate | Loads | Loaded and rendered; sign-in, playback and interaction not checked |
| Hacker News | Loads | Loaded and rendered; sign-in, playback and interaction not checked |
| Internet Archive | Loads | Loaded and rendered; interaction not checked |
| Khan Academy | Loads | Loaded and rendered; sign-in, playback and interaction not checked |
| Kick | Loads | Loaded and rendered; sign-in, playback and interaction not checked |
| Last.fm | Loads | Loaded and rendered; sign-in, playback and interaction not checked |
| MDN Web Docs | Loads | Loaded and rendered; sign-in, playback and interaction not checked |
| Netflix | Loads | Landing page renders; playback uses DRM and is not expected to work |
| Newgrounds | Loads | Loaded and rendered; sign-in, playback and interaction not checked |
| Notion | Loads | Loaded and rendered; sign-in, playback and interaction not checked |
| npm | Loads | Loaded and rendered; sign-in, playback and interaction not checked |
| OpenStreetMap | Loads | Loaded and rendered; sign-in, playback and interaction not checked |
| Photopea | Loads | Loaded and rendered; sign-in, playback and interaction not checked |
| Pinterest | Loads | Login page renders; signing in not checked |
| Reddit | Loads | Subreddit posts render; sign-in not checked |
| Replit | Loads | Loaded and rendered; sign-in, playback and interaction not checked |
| Roblox | Loads | Loaded and rendered; sign-in, playback and interaction not checked |
| SoundCloud | Loads | Loaded and rendered; sign-in, playback and interaction not checked |
| Speedtest | Loads | Loaded and rendered; sign-in, playback and interaction not checked |
| Spotify | Loads | Loaded and rendered; sign-in, playback and interaction not checked |
| Stack Overflow | Loads | Loaded and rendered; sign-in, playback and interaction not checked |
| Steam | Loads | Loaded and rendered; sign-in, playback and interaction not checked |
| Telegram | Loads | QR login page renders; signing in not checked |
| Trello | Loads | Loaded and rendered; sign-in, playback and interaction not checked |
| Tumblr | Loads | Loaded and rendered; sign-in, playback and interaction not checked |
| Twitch | Loads | The front-page live player played video in testing |
| W3Schools | Loads | Loaded and rendered; sign-in, playback and interaction not checked |
| Wikipedia | Loads | Articles and search verified |
| YouTube | Loads | Search results and video playback verified |
| Brave Search | Partial | Homepage loads; searches returned a 500 error in testing |
| Chess.com | Partial | Page loads, but its styles did not apply in testing |
| DuckDuckGo | Partial | Homepage loads; searches got DuckDuckGo's error page (418) in testing |
| Figma | Partial | Inconsistent: rendered in one test run, blank in another |
| Google | Partial | Homepage loads; searches got Google's "unusual traffic" check |
| Lichess | Partial | Inconsistent: rendered in one test run, blank in another |
| TikTok | Partial | Loads, then shows a slider puzzle check |
| Genius | Doesn't work | Shows a Cloudflare security check (seen with a headless test browser) |
| IMDb | Doesn't work | Shows a "confirm you are human" check (seen with a headless test browser) |
| Instagram | Doesn't work | Blank page: its login redirect did not render |
| itch.io | Doesn't work | Shows a Cloudflare security check (seen with a headless test browser) |
| Threads | Doesn't work | Blank page after load |
| Vimeo | Doesn't work | Shows a Cloudflare security check (seen with a headless test browser) |
| Wolfram Alpha | Doesn't work | Returned 403 Forbidden |
| X | Doesn't work | Blank page after load |

## Added in 2.0

| Site | Result |
| --- | --- |
| Python (python.org) | Not tested yet. Labelled "Not tested" in the app until the suite runs it. |

## Interaction checks for 3.0

Run on 2026-12-16 with headless Chromium (Playwright) against a local server, from a home
connection. These are one-off observations, not the labelled suite, so they don't change any
label in the app.

| Site | What was checked | Result |
| --- | --- | --- |
| httpbin.org | Cookie set on a redirect, then read back; request headers | Works |
| echo.websocket.org | WebSocket from a proxied page, send and echo | Works |
| react.dev | Client-side link to /learn | Works |
| play2048.co | Arrow keys move tiles | Works |
| test-videos.co.uk | Direct MP4 plays | Played to 10 s |
| upload.wikimedia.org | Ogg audio (`application/ogg`) | Played 6 s |
| theverge.com | Scroll and lazy images | Scrolled 4000 px, 60 images loaded |
| slither.io | Page and canvases load | Loaded; the game itself wasn't played |
| poki.com game page | Page and game frame load | Loaded; the game wasn't started |
| example.com | localStorage and sessionStorage | Works |
| python.org, codeload.github.com | Downloads with real file names | Saved (10.8 MB zip and a repo zip) |
| Bing | Search results | Works |
| Google, DuckDuckGo, Brave, Startpage, Mojeek, Ecosia | Search results | Bot check or block for this IP after heavy automated testing |
| BBC article, Wikimedia Commons player | Article click; video player | Not verified (timed out; needs a click) |

## Sites outside the directory (Prima Lux)

Shirasaya has no list of allowed sites: you can type any address. The relay only refuses ports
other than 80 and 443, private and local addresses, and any hosts an operator adds to
`SHIRASAYA_BLOCKED_HOSTS` (empty by default).

To check that arbitrary addresses work, the same load test ran on 12 sites that aren't in the
directory, on 2026-12-16 (headless Chromium, local server, home connection):

```powershell
$env:COMPAT_URLS = "https://www.bbc.com/news,https://www.nytimes.com"
npx playwright test compat.spec --project=compat
```

| Result | Sites |
| --- | --- |
| Loaded and rendered | bbc.com/news, britannica.com, cnn.com, coolmathgames.com, espn.com, geoguessr.com, nasa.gov, poki.com, twitch.tv/directory, weather.gov |
| Rendered little or no content | nytimes.com |
| Error page | ebay.com ("Something went wrong") |

"Loaded and rendered" has the same meaning as above: sign-in, playback and interaction weren't
checked. These results are written to `compat-results/adhoc/` and never change a label in the app.

### Ultraviolet

Ultraviolet was considered as a fallback engine and not added. It rewrites pages the same way Scramjet does (so the sites that fail above would most
likely fail there too), and a second service worker would double the code that intercepts every
request. Scramjet remains the only engine.

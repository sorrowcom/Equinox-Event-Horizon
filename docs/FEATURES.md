# Features that work, and how we know

Baseline taken 2026-12-17 from commit `6615049` (tag `pre-shirasaya`, Shirasaya 3.1.0, unreleased), before
the Shirasaya upgrade. Roll back with `git checkout pre-shirasaya`. Every stage of the upgrade re-runs
the checks at the end of this file and must keep every row working.

**Test** means an automated test exercises it (named below). **Seen** means it was observed working
in Chromium screenshots (`node scripts/screens.mjs`) on 2026-12-17. **Code** means the code is
there and was used during earlier releases, with no automated check.

## Proxy and connection

| Feature | Evidence |
| --- | --- |
| Pages load through Scramjet and the Wisp relay, not a plain iframe | Test: `loads a page through the Scramjet proxy` |
| Relay refuses private-network and non-web-port destinations, explained in plain words | Tests: `relay refuses private-network targets`, `explains a destination the relay refuses`, unit relay tests |
| Blocked relay explained instead of Scramjet's raw error | Test: `explains a blocked relay` |
| Reconnects after idle drops and server restarts | Tests: `pages still load after the relay drops…`, `…after the server restarts` |
| Backup relays and automatic failover (Connection Center) | Test: `tabs move to a healthy backup relay` |
| Downloads with real file names, download manager | Test: `a file opened in a tab downloads…` |
| Security headers, rate limits, origin checks, admin token | Unit: `server.test.js` (27 tests) |
| Remote access through a Cloudflare tunnel, with pairing or public mode | Unit tests and a real tunnel run (PROGRESS.md 3.1) |

## Tabs and browsing

| Feature | Evidence |
| --- | --- |
| Open, switch, close, reopen closed tab | Test: `tabs: open, switch, close and reopen` |
| Private tabs (no history) | Test: `private tab is marked and adds nothing to history` |
| Session restore after reload | Test: `session is restored after reload`; Seen |
| Pin, mute, duplicate, drag to reorder | Code (`Tabs.tsx` tab menu) |
| Tab groups (add to new group, move, remove) | Code (`Tabs.tsx`, `createGroup`/`groupTab`) |
| Vertical tabs, tab styles and widths | Code; settings rows |
| Workspaces, with optional isolated cookies; snapshots | Code (`Workspaces.tsx`) |
| Background tab suspension | Code; setting |
| Split view, picture-in-picture, reading mode, find in page | Code (`actions.ts`); keyboard shortcuts |
| Per-site page zoom and interface zoom | Code (`siteZoom`) |
| Address bar suggestions, search engines (Bing default), bot-check alternatives | Seen (suggestions); Code |
| Bookmarks: toolbar star, bookmarks bar, search, import and export | Test: `bookmarks: add from toolbar and show in bar`; Seen |
| Bookmark folders: create (kept while empty), move, rename, delete with undo; rename a bookmark in place | Test: `bookmarks: folders, move, rename and delete with undo` |
| Page screenshot: the browser asks to share the tab, one frame is cropped to the page and saved as PNG. Desktop Chrome and Edge only; elsewhere it says so | Test: `screenshot: captures the page area…` |
| History: search, clear, retention | Seen; Code |
| Open site directly, copy link | Code (main menu) |

## Home and look

| Feature | Evidence |
| --- | --- |
| Home: wordmark, search, dock with shortcuts and constellations, clock, status, immersive view | Test: `home renders wordmark, search and quick access`; Seen |
| Phone layout without horizontal overflow, touch | Test: `mobile home fits the screen…`; Seen |
| Video wallpapers with seamless loop, pause while browsing; still frame with reduced motion | Code; unit wallpapers test. **Note:** `gargantua.mp4` is HEVC and Chromium here can't play it, so it falls back to the rendered black hole |
| Rendered black hole and scenes, Singularity Studio | Seen |
| Workshop, themes: 15 starter themes, search, favourites, colours, font, corners, glass blur and tint, cursor effect, interface sounds, motion, live preview, save, duplicate, delete with undo | `workshop: 15 starter themes…` |
| Workshop, sharing: theme files (old Equinox files still import) and SHR1. share codes, both validated against a fixed schema | `workshop: … share codes` |
| Workshop, wallpapers: browse, search, hover preview, favourites, upload image or video, crop (zoom, position, fit), trim, blur, dim, speed, still frame | `workshop: Customize opens wallpapers…` |
| Auto theme from a wallpaper (its still or a video frame) | `workshop: Customize opens wallpapers…` |
| Cursor trail effects | Code; settings |
| Liquid glass or solid surfaces, Lite mode | Seen (3.1 checks) |
| Opening animation | Seen (3.1 checks) |

## Tools and settings

| Feature | Evidence |
| --- | --- |
| Command palette (commands, tabs, bookmarks, sites, history) | Test: `command palette runs commands`; Seen |
| First-run setup: look (4 starter themes), wallpaper (moving, still, black hole), widgets, text size, high contrast, search engine, graphics | Test: `first-run setup…` |
| Profiles: own settings, tabs, history, bookmarks, shortcuts, widgets, AI chats and backups; Main keeps existing data; cookies, wallpapers and downloads list shared | Test: `profiles keep their own data…` |
| Text size (all interface text, 85 to 150%), high contrast (System, On, Off), data saver (Automatic, On, Off) | Test: `text size, high contrast and data saver` |
| Export and import include custom themes and widgets; old Equinox exports still import | Test: `export includes themes and widgets…` |
| Undo for deletes: bookmarks, bookmark folders, history entry, clear history, shortcuts, workspaces, snapshots, themes, widgets, to-dos, events, downloads list, AI chats | Tests: `undo brings back…`, `bookmarks: … undo`, `widgets: … undo` |
| Video wallpaper pauses while a site is open or the tab is hidden | Code (`Home.tsx` Backdrop) |
| Home widgets: clock (second time zone), weather (place name, Open-Meteo via the server), notes, to-do, timer, calendar, music; drag or arrow to reorder, add, remove with undo; data kept in this browser | Test: `widgets: open, add, reorder…` |
| Timer rings while browsing | Test: `timer rings when it ends…` |
| Music widget: play, pause and mute media in open tabs; play your own audio files | Code (`Widgets.tsx`); some site players ignore outside controls |
| Tools panel: calculator (parser, no eval), unit converter (8 categories), translator (on-device, server AI, or Google Translate, saying which) | Test: `tools: calculator, unit converter and an honest translator` |
| Rebindable keyboard shortcuts | Code (Settings, Browsing) |
| Settings persist, reset; settings search | Tests: `settings persist across reloads and reset`, `settings search finds settings` |
| Settings export, import, automatic backups and restore | Code (Settings, Advanced) |
| First-run setup (onboarding) | Code (`Onboarding.tsx`) |
| Privacy and Security Center | Seen |
| Shirasaya AI sidebar (needs a provider) | Unit: `ai.test.js` |
| Install as an app (PWA), own window, fullscreen | Code |
| Help and network diagnostics, What's new | Code |
| Desktop launcher: start, stop, restart, crash recovery, welcome, channels, reset | `launcher/test/smoke.mjs` |

## The check

```powershell
npm run typecheck; npm run build; npm run test:unit
npx playwright test --project=chromium --project=mobile
node scripts/screens.mjs <folder>
```

`scripts/screens.mjs` needs a server on port 8099 and screenshots every main screen at 1440×900
and 390×844, each from a fresh browser profile, including a page loaded through the proxy.

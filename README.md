<p align="center">
  <img src="web/public/favicon.svg" width="72" height="72" alt="" />
</p>

<h1 align="center">Shirasaya</h1>

<p align="center">A web proxy browser built on <a href="https://github.com/MercuryWorkshop/scramjet">Scramjet</a>. You get tabs, history and bookmarks, and every page loads through a server you run.</p>

<p align="center">
  <a href="https://github.com/sorrowcom/Equinox-Event-Horizon/actions/workflows/ci.yml"><img src="https://github.com/sorrowcom/Equinox-Event-Horizon/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://github.com/sorrowcom/Equinox-Event-Horizon/releases/latest"><img src="https://img.shields.io/github/v/release/sorrowcom/Equinox-Event-Horizon?color=b9bdc7&labelColor=0e0f13" alt="Latest release" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-b9bdc7?labelColor=0e0f13" alt="License: AGPL-3.0" /></a>
</p>

![Shirasaya home page](docs/screenshots/home.png)

Shirasaya runs as a small Node server. Websites load inside the Shirasaya interface. Their requests
are rewritten by Scramjet in a service worker, then tunnelled over a WebSocket (Wisp) to your
server, which fetches them. This is a real proxy, not an iframe of the original site.

> **What Shirasaya isn't:** it does not make you anonymous. Sites see the server's IP address. The
> server's host can see connection metadata. Network administrators can see that you connect to
> the Shirasaya server. Private tabs only stop Shirasaya from saving history and cookies on your device.

## Get it

### Desktop launcher

Download from the [latest release](https://github.com/sorrowcom/Equinox-Event-Horizon/releases/latest) and
check the file against `SHA256SUMS.txt`. The launcher includes everything it needs: no Node.js
required. It starts, stops and restarts the server, recovers from crashes, and shows health and
live graphs. It also has searchable logs, profiles and settings backups, copies the dashboard
token, and can download updates, keeping a file only if its SHA-256 matches the release's.

| Platform | File | Tested |
| --- | --- | --- |
| Windows x64 | `…-portable-x64.exe` (no install) or `…-setup-x64.exe` | On Windows 11: launcher smoke test of the packaged app (start, stop, restart, crash recovery). For 4.0.x the installer and portable file weren't run on their own |
| macOS (Apple silicon) | Not in 4.0.1 | GitHub had no macOS runner available for this release; build it from `launcher/` with `npm run dist:mac` |
| Linux x64 | `…-linux-x86_64.AppImage` | Built on GitHub's Ubuntu runner, smoke-tested there unpacked; the AppImage and a Linux desktop weren't tested |

Use Shirasaya anywhere: the launcher can give your PC a public HTTPS address through a Cloudflare
Tunnel, so your other devices can use it from any network. Only devices you pair can use it,
unless you choose to let anyone with the link in, and then everyone's browsing goes through your
PC and internet connection. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md#use-it-from-any-network-cloudflare-tunnel).

Portable mode: create a folder named `Shirasaya Data` next to the portable exe and the launcher keeps
its settings, logs and wallpapers there instead of in AppData.

None of the builds are code-signed. On Windows, SmartScreen warns on first run (More info → Run
anyway). On macOS, right-click the app and choose Open the first time. On Linux, run
`chmod +x` on the AppImage first.

![Shirasaya Launcher](docs/screenshots/launcher.png)

### Docker (for hosting)

```sh
cp .env.example .env   # set SHIRASAYA_DOMAIN
docker compose up -d --build
```

Caddy gets an HTTPS certificate for your domain. Read [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)
first: several hosting providers forbid running proxies.

### From source

Needs Node.js 24 or newer.

```sh
npm ci
npm run build
npm start              # http://localhost:8080
```

For development, `npm run dev` runs Vite with hot reload on port 5173, plus the backend.

## Features

- **Prima Lux home:** live video wallpapers (bring your own, see docs/DEPLOYMENT.md), the Orbital
  Dock and constellations, and a ray-traced black hole as an alternative (four looks),
  and a new opening.
- **Shirasaya AI:** a sidebar for chat, writing, code, translation, explanations and page
  summaries, using Claude or a local model server the server's operator sets up.
- **Your devices, through your PC:** Shirasaya Launcher serves Shirasaya to your other devices. There
  is no password, so keep it on your own network or Tailscale. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md#use-it-on-your-own-devices-served-from-your-pc).

- **Home:** a video wallpaper, an animated scene (Event Horizon, Horizon, Orbit, Celestial, Minimal, Custom) or your own image. Also a search bar with an engine picker and grouped suggestions,
  quick access with folders and drag to rearrange, Popular, Recent and Most visited collections,
  and live connection status.
- **Motion:** a cinematic opening with a short version for later launches, a cursor-reactive
  wordmark, eight cursor effects and adjustable hover effects. Reduced motion turns all of it
  off.
- **Browsing:** tabs with drag, pins, groups, hover cards, search, vertical tabs and session
  restore. Plus workspaces (optionally with separate cookies), resizable split view, reading
  mode, picture-in-picture, per-site zoom, snapshots, find in page and bangs (`!w`, `!g`, `!b`,
  `!d`, `!br`, `!s`).
- **When a page won't load,** Shirasaya says whether the server, the relay connection or the site
  is the problem, and retries once by itself.
- **Workshop:** wallpapers and themes in one place. Add your own images and videos with crop,
  trim, blur, dim and speed; edit colours, font, corners, glass, cursor and sounds with a live
  preview; make a theme from a wallpaper; share themes as a file or a code. Fifteen starter themes.
- **Widgets and tools:** clock, weather, notes, to-do, timer, calendar and music on the home page,
  and a calculator, unit converter and translator in the Tools panel.
- **Comfort:** first-run setup, profiles, text size, high contrast, data saver and undo for deletes.
- **Private tabs:** a separate proxy controller whose cookies and history are never saved.
- **Privacy and Security Center**, a server dashboard (admin token), a command palette
  (`Ctrl K`), searchable settings with daily backups, rebindable shortcuts, and bookmarks import
  and export.
- **Graphics presets** from Ultra performance (no WebGL) to Ultra quality. Resolution adapts
  when frames slow down.
- **Installable PWA** that works alongside Scramjet's service worker.

![Workshop, themes](docs/screenshots/themes.png)

![Home widgets](docs/screenshots/widgets.png)

### Keyboard shortcuts

Browsers reserve `Ctrl T`, `Ctrl W` and `Ctrl N` for themselves, so Shirasaya defaults to `Alt`.
Every shortcut can be changed in Settings → Browsing.

| Action | Keys | Action | Keys |
| --- | --- | --- | --- |
| Command palette | `Ctrl K` | New tab | `Alt T` |
| Split view | `Alt Shift S` | Reading mode | `Alt Shift R` |
| Next / previous workspace | `Alt Shift →` / `Alt Shift ←` | Page zoom | `Ctrl +` / `Ctrl -` / `Ctrl 0` |
| Close tab | `Alt W` | Reopen closed tab | `Alt Shift T` |
| Private tab | `Alt Shift P` | Next / previous tab | `Alt →` / `Alt ←` |
| Address bar | `Alt L` | Reload | `Alt R` |
| Find in page | `Alt F` | Bookmark page | `Alt D` |
| History | `Alt Y` | Bookmarks | `Alt B` |
| Settings | `Alt ,` | Fullscreen | `Alt Enter` |

## Compatibility

All 61 directory sites in 1.0 were loaded through the proxy in an automated run, and every screenshot
was reviewed: **46 load, 7 load partially and 8 don't work**. YouTube search and playback, Twitch
live video, Reddit, Wikipedia and Startpage search were checked in more depth. Google, DuckDuckGo
and Brave searches hit bot checks or errors, so **Startpage is the default search engine**.
X, Threads and Instagram rendered blank. Python (python.org), added to quick access in 2.0, has
not been tested yet and is labelled that way.

The tests ran in a headless browser, and some sites block those specifically. Results in an
ordinary browser and from datacenter IPs have not been measured. The full table, the method and
its limits are in [COMPATIBILITY.md](COMPATIBILITY.md).

## Performance

**2.0 frame timing.** The home page with the Horizon scene on Balanced averaged 4.2 ms a frame,
with a 95th percentile of 4.3 ms and no frames over 20 ms out of 180. That was measured on
2026-12-16 in Chromium on a 240 Hz development machine with `requestAnimationFrame` deltas; see
[PROGRESS.md](PROGRESS.md) for the method. Load times were not re-measured for 2.0.

**1.0 load times.** These come from Playwright and the browser's Performance APIs, not Lighthouse
(Lighthouse failed to run in the test environment). Measured on 2026-12-16 against a local 1.0
production build, with the median of three runs, home page, 1440×900, globe on Balanced:

| | First contentful paint | Search box ready | Layout shift | Globe frame rate | Transferred |
| --- | --- | --- | --- | --- | --- |
| Desktop (no throttling) | 140 ms | 161 ms | 0 | 60 fps | 1.4 MB |
| 4× CPU slowdown | 404 ms | 571 ms | 0 | 58 fps | 1.4 MB |

The 1.4 MB includes the Scramjet engine (WASM) and the libcurl transport, which are needed before
any page can load. The 3D globe is a separate lazy chunk. Every file is served pre-compressed
(Brotli and gzip). Network latency was not simulated.

## Security

The relay only connects to ports 80 and 443. It refuses private, loopback, link-local and cloud
metadata addresses *after* DNS resolution, which defeats DNS rebinding. WebSocket upgrades must
come from the app's own origin. Connections, streams and request rates are limited per IP. There
is a strict CSP, and the admin API needs a token and is off without one. At the default log level,
no browsing URLs are logged. These protections are covered by tests in `tests/unit/`. See
[SECURITY.md](SECURITY.md) for the threat model and how to report a vulnerability.

## Documentation

- [COMPATIBILITY.md](COMPATIBILITY.md): per-site results and how they were measured
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): hosting, HTTPS, configuration, provider policies
- [SECURITY.md](SECURITY.md): protections, limits, reporting
- [CHANGELOG.md](CHANGELOG.md), [ROADMAP.md](ROADMAP.md), [PROGRESS.md](PROGRESS.md), [HANDOFF.md](HANDOFF.md)

## Known limitations

- Service workers need HTTPS or `localhost`, so a plain `http://` LAN address can show the page but
  can't proxy anything.
- Site-initiated downloads, DRM video (Netflix playback), WebRTC calls and pop-up sign-in flows are
  not supported or not tested.
- The about:blank "cloaking" some proxies offer is deliberately not included. Shirasaya always
  identifies itself as Shirasaya.
- The tab audio indicator updates when a page loads, not live.
- Workspaces with separate cookies still share each site's local storage.
- 2.0's animations were profiled in Chromium only.

## Credits and license

Built on [Scramjet](https://github.com/MercuryWorkshop/scramjet),
[libcurl-transport](https://github.com/MercuryWorkshop/libcurl-transport) and
[wisp-js](https://github.com/MercuryWorkshop/wisp-js) by Mercury Workshop. Brand icons come from
[Simple Icons](https://simpleicons.org) (CC0), and the typeface is
[Geist](https://vercel.com/font) (OFL).

Shirasaya is licensed under the [GNU AGPL-3.0](LICENSE). If you run a modified version as a public
service, you must offer its source to the people who use it.

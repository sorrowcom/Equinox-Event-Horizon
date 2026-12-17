# Changelog

## 4.0.1 (2026-12-17)

### Fixed
- Shirasaya Launcher 4.0.0 didn't keep using the `Equinox Launcher` data folder after updating
  from Equinox, so it started with default settings and an empty wallpapers folder. It checked
  whether the new `Shirasaya Launcher` folder existed, and Electron creates that folder by itself
  at startup. It now checks for the settings file. If you updated to 4.0.0 and didn't change any
  launcher settings, 4.0.1 goes back to your Equinox settings, wallpapers and backups.
  If you did change settings in 4.0.0, those are kept, and your old folder stays where it was.

## 4.0.0 (2026-12-17): Shirasaya

Equinox is now Shirasaya, after the plain white scabbard that holds a blade at rest. 3.1.0 was
never published; everything in it is part of this release.

### Name, look and opening
- New name everywhere: the app, the launcher, the wordmark, files and settings. Settings, tabs,
  history, bookmarks and the launcher's data folder carry over; `EQUINOX_*` environment variables
  still work, and `SHIRASAYA_*` wins when both are set.
- A new mark: a tsuba ring, a white petal and the glint of a blade.
- The opening is the blade's glint and a burst of petals, then the home page with whatever
  wallpaper you chose, image or video. Skipped with reduced motion and in Lite mode.
- Wallpapers can come as a set: WebM, MP4 and a still with the same name. The still is used for
  data saver, Lite mode, reduced motion, and any video the browser can't decode.
- A darker scrim and a text halo keep the home page readable on bright wallpapers, and panels and
  widget cards use denser glass.

### Workshop
- Wallpapers and themes in one place, replacing Theme Studio and the wallpaper part of Wallpaper
  Studio (which is Singularity Studio again). Browse, search, preview and favourite both.
- Your own images and videos, with crop (zoom, position, fit), trim, blur, dim and speed.
- Theme editor: colours, font, corner roundness, glass blur and tint, cursor effect, interface
  sounds (made by the browser, off by default) and motion, with a live preview.
- Make a theme from any wallpaper's colours. Share themes as a file or as a code (`SHR1.`); both
  go through the same validation. Fifteen starter themes, six of them new.

### Browsing
- Bookmark folders: create, rename, move and delete, all with undo.
- Take a screenshot of a page: the browser asks to share the tab, one frame is cropped to the page
  and saved as a PNG. Desktop Chrome and Edge only; other browsers say so.

### Home and tools
- Widgets on the home page, off until you open them: clock with a second time zone, weather,
  notes, to-do, timer, calendar and music. Drag or use the arrows to reorder. The timer rings
  anywhere in Shirasaya.
- Weather is looked up by place name through the server (Open-Meteo); Shirasaya never asks for
  your location. The music widget controls media playing in your tabs (some site players ignore
  outside controls) and plays audio files from your device.
- Tools panel: calculator, unit converter and translator. The translator uses the browser's
  on-device translator when there is one, else the server's AI if its operator set one up, else
  opens Google Translate, and says which before any text leaves.

### Comfort
- First-run setup covers look, wallpaper, widgets, text size and contrast.
- Profiles: separate settings, tabs, history, bookmarks, shortcuts, widgets and AI chats in one
  browser. Site cookies and sign-ins are shared between profiles.
- Text size for all of Shirasaya's text, high contrast, and data saver.
- Undo for deletes across the app. Export and import carry your themes and widgets.

### Server
- `/api/weather` (place names only, cached). The server's outbound requests are listed in
  SECURITY.md.

## 3.1.0 (2026-12-16): Prima Lux II

Not published on its own; released as part of 4.0.0.

### Use Equinox anywhere
- Equinox Launcher can give your PC a public HTTPS address through a Cloudflare Tunnel, so phones
  and other computers can use Equinox from any network, with no router or firewall changes. The
  launcher downloads `cloudflared` from Cloudflare's GitHub releases and checks its SHA-256
  against the release notes before running it.
- Paired devices only (the default): visitors through the tunnel see a pairing page until they
  open the pairing link from the launcher, which sets a device cookie. The key travels in the
  link's fragment, so it is not sent in requests or logged. Unpaired visitors cannot open the
  relay. Unpair all devices replaces the key. Pairing attempts are limited to 10 a minute.
- Anyone with the link (opt-in, with a warning): the pairing gate is off, and every visitor's
  browsing goes through your PC and internet connection. Per-visitor rate and socket limits
  still apply, using Cloudflare's visitor address.
- Your own domain: paste a Cloudflare Tunnel token and domain to use a named tunnel instead of a
  random `trycloudflare.com` address. The token is stored in the launcher's data folder, outside
  settings and backups. Not tested in this release (it needs a Cloudflare account and domain).
- Quick tunnels are Cloudflare's free testing service with no uptime guarantee; the address
  changes each time the tunnel starts.

### Lite mode and weak devices
- Lite mode removes blur, holds video wallpapers on a single frame (loading one copy, metadata
  only), replaces WebGL scenes with the plain background, skips the intro and minimises motion.
- Automatic (the default) turns it on for devices with data saver, no usable WebGL, software
  rendering, 2 or fewer cores, 2 GB or less memory, or both 4 or fewer cores and 4 GB or less.
  It also turns on if frames stay slow at the lowest automatic graphics preset.

### Liquid glass
- Panels, menus, dialogs, the toolbar, search bar, toasts, Equinox AI, Singularity Studio and
  the dock use clear liquid glass with a bright top edge. Settings, Appearance, Interface
  surfaces switches back to solid; Lite mode always uses solid.

### New mark and intro
- A redrawn mark: the horizon ring with an orbit of light crossing behind and in front of it and
  a flaring point of light. New favicon, app icons and launcher logo.
- A new opening: a star field, the point of light charging into a four-point flare, then one
  soft burst with a shockwave and orbit ring as the dark opens. Any key or click speeds it up.

### Not added
- about:blank mode is not included: it disguises Equinox as another page, which this project
  does not do.

## 3.0.0 (2026-12-16): Prima Lux

### Prima Lux
- Live video wallpapers. The server lists and streams videos and images from a local wallpapers
  folder (`EQUINOX_WALLPAPERS`, default `./wallpapers`, not in git). Two copies of each video
  crossfade at the loop point; playback pauses while you browse or the page is hidden, and
  reduced motion holds a still frame. Wallpaper Studio adds your own video, image or GIF, kept
  in this browser's IndexedDB (up to 400 MB), with blur, brightness, position, speed and fit.
- The two supplied black hole videos are not included in the repository or release downloads:
  their redistribution rights could not be verified. Put your own copies in the wallpapers
  folder (see docs/DEPLOYMENT.md). Without any, the rendered black hole is used.
- New home: left-column EQUINOX wordmark and search that leave the singularity in view; the
  Orbital Dock with cursor magnification and constellations (named site sets, plus Popular,
  Recent and Most visited). New installs start with YouTube, TikTok, Discord, Twitch, Spotify,
  Chess.com, Reddit and GitHub.
- A new mark (first light over a horizon), favicon and app icons, and a new opening.
- The access code is gone: Equinox opens directly. Relay protections and the admin token are
  unchanged; anyone who can reach the server can use it.
- A clock beside the connection status, and Immersive view: everything but the wallpaper hides
  until the next click or key.
- Any address works: there is no site allow-list. 10 of 12 sites outside the directory loaded in
  a test run (see COMPATIBILITY.md). Ultraviolet was evaluated as a fallback and not added.
- Launcher: the new mark and opening, a first-launch welcome, stable and experimental update
  channels, Reset settings to defaults (with a backup), What's new, and a portable mode (create
  an `Equinox Data` folder next to the portable exe).

### Rendered black hole
- A ray-traced Schwarzschild black hole replaces the Singularity scene. Each ray is solved as a
  planar orbit (Binet equation, RK4), so the shadow edge is exact. The disk uses a thin-disk flux
  profile with temperature colour, Keplerian shear, Doppler beaming and gravitational redshift;
  the photon ring is analytic; output is ACES tone mapped. Measured at 60 fps (the display's
  vsync limit) at 1080p and 4K, high and ultra quality, on an RTX 4070 SUPER in Chromium.
  Weaker GPUs were not measured.
- Four looks (Event Horizon, Singularity, Void, Accretion) and Singularity Studio, with import
  and export. Eclipse is retired (saved settings move to Event Horizon); Celestial is a starfield.

### Equinox AI
- A sidebar (Alt+I) that streams replies from Claude (Anthropic SDK) or any OpenAI-compatible
  server such as Ollama. Off unless the server sets a provider; keys stay on the server.
  Same-origin only, rate limited per visitor, validated requests, refusals reported.
- Summarize this page asks before sending a page's text (with a "Don't ask again" option).
  Replies can be regenerated, questions edited and resent, past chats searched, and a chat
  exported as Markdown.
- Tested against local stand-in providers only: no real model was called while building it.

### Your devices, through your PC
- Equinox Launcher accepts an HTTPS address (for example from `tailscale serve`) so phones and
  other computers can use Equinox through your PC. Devices on plain HTTP are told why the
  proxy can't run there. The Tailscale route itself was not tested here.

### Connections, downloads, search
- Multi-server failover: relays from the server, `EQUINOX_RELAYS` and the user are measured;
  failing ones back off; open tabs move to a healthy relay without reloading.
- A download manager with real file names, progress, cancel and retry. Ogg audio plays in the tab.
- Bing by default; a bot-check page offers the same search on another engine.

### Project
- New home: https://github.com/sorrowcom/Equinox-Event-Horizon. The launcher checks it for updates.

## 2.0.0 (2026-12-16): the Motion Update

### Connection reliability
- When a page fails to load, Equinox now finds out why. It checks the server, then the relay
  WebSocket, then the site, and says which one failed and what to do. If the relay is healthy
  it retries once by itself. Replaces Scramjet's raw "Could not connect to server" page.
- The relay prefers IPv4 when resolving sites (`dns_result_order: ipv4first`), which fixes
  failures on networks that advertise IPv6 but can't route it. The private-address filter is
  unchanged and still applies to whichever address is chosen.
- Stale service workers from other apps on the same origin are removed. A service worker that
  never starts now times out after 15 seconds with a readable error.

### Home and motion
- A new home page: a new mark and metal wordmark that react to the cursor, a search bar with an
  engine picker and grouped suggestions (open tabs, quick access, bookmarks, history, search),
  quick access with Wikipedia, GitHub, Hacker News, MDN and Python, and shortcut collections
  (Popular, Recent, Most visited). Connection status sits bottom left, Customize bottom right.
- Seven scenes: Horizon, Eclipse, Orbit (the globe), Celestial, Singularity, Minimal and Custom,
  plus your own image. They crossfade when you switch and pause while you're on a website.
- A cinematic opening: a point of light, converging particles, the eclipse ring, the mark drawing
  in, the wordmark and a light sweep, then the ring grows into the planet's horizon. Later
  launches play a short version. A key or click fast-forwards it, and it's skipped entirely
  with reduced motion.
- Eight cursor effects (Stardust, Particle trail, Comet, Fluid ribbon, Soft glow, Orbit, Minimal,
  Off) with length, density, size, speed, glow, opacity, fade and colour. Canvas-based, using a
  pre-rendered glow sprite. Off on touch screens and with reduced motion.
- Magnetic buttons, cursor lighting, tilting tiles and a conic focus ring on the search bar, all
  adjustable (Full, Subtle, Off).

### Browsing
- Workspaces, each with its own tabs, name, icon and colour, and optionally separate cookies that
  are never written to disk. They can be exported and imported. Switch with Alt+Shift+Left/Right.
- Resizable split view (Alt+Shift+S), reading mode (Alt+Shift+R), picture-in-picture, per-site
  page zoom (Ctrl +/-, remembered per site), session snapshots, and a startup page.
- Tab hover cards, three tab styles, a compact layout and a glass toolbar. The address row only
  appears on websites.

### Customisation
- Theme Studio with nine built-in themes: Equinox Original, Obsidian, Midnight, Platinum, Eclipse,
  Celestial, Aurora, Monochrome and Singularity. Every colour can be edited live, and themes can be
  saved, duplicated, imported and exported. Imported files are size-limited, and every value is
  validated against a fixed list of keys, hex colours, enums and ranges. Nothing in them runs.
- Five graphics presets, from Ultra performance (no WebGL scenes) to Ultra quality. Scenes lower
  their render resolution when frames slow down. If that isn't enough they step the preset down,
  but never below Performance on their own, and they say so when they do.
- Daily settings backups in the browser (last 5), restorable from Settings.

### Privacy, security and the server
- A Privacy and Security Center that explains who can see what, with the related controls.
- An admin dashboard in the app: live graphs of relay connections, requests per second, CPU and
  memory, plus counters. It needs the admin token, which it keeps only in memory. The server keeps
  10 minutes of samples. It records counts only, never addresses or URLs.

### Launcher 2.0
- An animated mark and wordmark, graphs for CPU, memory and connections, log search with
  highlighting and level filters, copy logs, profiles (named port and network settings),
  settings backups on every change (last 10), an option to turn off automatic restart, a copy
  button for the dashboard token, and a troubleshooting section.
- Verified updates: "Download and verify" fetches the release file for your system and the
  release's `SHA256SUMS`. It keeps the file only if the hash matches. It never runs the file.
- The free-port check now also tries to connect, because on Windows a bind to 127.0.0.1 can
  succeed while another server holds 0.0.0.0 on the same port.

## 1.0.0 (2026-12-16)

First release.

### Proxy and server
- Scramjet 2.1 proxy engine with the libcurl transport over a Wisp WebSocket relay (wisp-js).
- Fastify server that serves the app, a pinned and allow-listed Scramjet runtime, and APIs for
  health, status and search suggestions, plus an admin stats API behind a token.
- Relay restricted to ports 80 and 443, with private and loopback addresses blocked after DNS
  resolution. Per-IP limits, Origin checks, a strict CSP and security headers.
- All assets pre-compressed with Brotli and gzip at build time.

### Browser
- Tabs: drag, pin, groups, duplicate, reopen closed, search, vertical layout, session restore.
- Address bar with suggestions and bangs, find in page, mute, zoom, fullscreen, bookmarks bar.
- Private tabs on a separate controller whose cookies and history are not saved.
- History, bookmarks (import and export as HTML or JSON), a site directory with tested
  compatibility labels, a help centre and diagnostics.
- Command palette, searchable settings with import and export, rebindable shortcuts.
- Startpage is the default search engine. It returned results through the proxy in testing, while
  Google, DuckDuckGo and Brave did not.

### Design
- Eclipse identity, Geist typeface, and four themes.
- An interactive WebGL globe with a terminator line, an animated wordmark, and an optional
  skippable intro.
- Graphics presets with a device-based recommendation and adaptive quality. Reduced motion is
  respected.

### Launcher
- Electron desktop app that runs the server on its bundled Node. It provides start, stop and
  restart, crash recovery, health, CPU, memory and connection stats, logs, settings, a tray icon
  and an update check.
- Windows x64 portable exe and NSIS installer; macOS arm64 dmg and Linux x64 AppImage (smoke-tested
  on CI runners).

### Deployment
- Docker image (non-root, read-only filesystem compatible) and Compose with Caddy for automatic
  HTTPS.
- CI: typecheck, build, unit and end-to-end tests on Node 24 and 26, dependency audit, and a Docker
  smoke test.

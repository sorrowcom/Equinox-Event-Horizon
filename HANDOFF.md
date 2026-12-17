# Handoff

Where Shirasaya 1.0.0 stands, and what to know before changing it.

## Layout

```
server/          Fastify server, Wisp relay, security (config.js, security.js, index.js),
                 ai.js (Shirasaya AI provider proxy)
web/             React app (Vite root). src/proxy/engine.ts is the only code that talks to Scramjet
  public/sw.js   Combined Scramjet + PWA service worker
scripts/         dev runner, postbuild (runtime copy + precompression), icon generators, compat merge
tests/unit/      Server security and AI proxy tests (node --test)
tests/e2e/       Playwright: app.spec, mobile.spec, compat.spec (all sites), compat-deep.spec
launcher/        Electron launcher (src/main.js supervisor, ui/ plain HTML, scripts/, test/smoke.mjs)
deploy/          Caddyfile for docker-compose
docs/            DEPLOYMENT.md, screenshots
```

## Commands

```powershell
npm ci; npm run build; npm start             # production build on :8080
npm run dev                                   # Vite on :5173 + backend on :8081
npm run test:unit                             # server security tests
npx playwright test --project=chromium --project=mobile
npx playwright test compat.spec --project=compat --workers=3; node scripts/compat-merge.js
cd launcher; npm ci; node node_modules/electron/install.js; npm run dist:win
node launcher/test/smoke.mjs "<path to Shirasaya Launcher.exe>"
```

## Things that will bite you

- **Zustand selectors must not return new arrays or objects.** That causes React error #185 (an
  infinite render loop). Select the stored array, then filter outside the selector.
- **Scramjet frame getters return real URLs**, not proxied ones. Anything that loads a resource
  for the UI (favicons, for example) must go through `frame.prefix + encodeURIComponent(url)`,
  or CSP will block it, and it would bypass the proxy anyway.
- **One service worker does two jobs.** `web/public/sw.js` routes Scramjet first, then caches the
  shell. Never cache `/api`, `/wisp` or proxied routes.
- **Runtime allow-lists live in two places:** `scripts/postbuild.js` (RUNTIME) and
  `server/index.js` (`rt(...)` calls). Keep them in step.
- **Playwright wipes `test-results/` on every run**, which is why compatibility output goes to
  `compat-results/`.
- **The compat tests share one IP.** Run them against the Playwright web server, which sets a high
  rate limit. A normal server would start answering 429 to parallel workers.
- **Windows path length.** The NSIS step of electron-builder fails on paths over 260 characters.
  Build the launcher from a short path (copy the `launcher/` folder somewhere like `C:\b`).
- **npm 11 skips install scripts.** After `npm ci` in `launcher/`, run
  `node node_modules/electron/install.js` to fetch the Electron binary.
- **electron-builder drops `node_modules` from extraResources.** `launcher/scripts/after-pack.js`
  copies the server's dependencies back in. Don't remove it.

- **`--sweep` is a registered `<angle>`** (the search bar's conic ring). Don't reuse it for a
  percentage: an invalid registered value silently drops the whole declaration. The wordmark's
  light band uses `--shine`.
- **Home renders under the tab bar** (so the scene shows through) and before it in the DOM. Tests
  must target the visible search box: use `omnibox(page)` from `tests/e2e/helpers.ts`.
- **Auto-adapt only counts frames while the page is visible and focused.** Background or hidden
  panes are throttled and look slow, which once stepped the preset down to Ultra performance.
- **Every cookie session is its own Scramjet controller** (`getController(session)` in
  `web/src/proxy/engine.ts`): `null` is shared, `"private"` is private tabs, and `w-<id>` is an
  isolated workspace. Each one has `persistCookies` replaced with a no-op.
- **The portable launcher can't be driven by `smoke.mjs`.** It unpacks itself and starts a child
  process. Check it by launching it and polling `/api/health` for the new version.

- **Wallpaper videos are not in git.** `wallpapers/` is ignored because the supplied videos'
  redistribution rights weren't verified. The server lists whatever is in that folder (or
  `SHIRASAYA_WALLPAPERS`); the launcher points it at its own data folder.
- **The in-app browser pane of the Claude desktop app can't register the service worker**, so it
  shows "Proxy failed to start". Use Playwright's Chromium to check proxied pages.
- **Python on Windows writes CRLF** unless you pass `newline=""`. The repository uses LF.
- **Testing any address:** `COMPAT_URLS=https://a,https://b npx playwright test compat.spec --project=compat`
  writes to `compat-results/adhoc/`, which never feeds `compat.json`.

- **Remote access depends on the bundled server.** After changing anything in `server/`, run
  `cd launcher && npm run prepare-server` before testing the launcher, or it runs a stale copy
  (this once let unpaired tunnel visitors in during a test).
- **Behind the tunnel, client IPs come from `CF-Connecting-IP`**, and only when the socket is
  loopback (cloudflared runs on the same PC). Don't trust that header otherwise.
- **Windows sets a `PUBLIC` environment variable.** Never use a bare `PUBLIC` name for a flag in
  test scripts.
- **Liquid glass is the unlayered `.lg` class** in `styles.css`, so it beats utility colours on
  the same element. Lite mode and the Solid setting set `html[data-surface="solid"]`, and Lite
  mode strips every `backdrop-filter`. Tailwind 4's `translate-*` classes use the `translate`
  property, which stacks with an inline `transform`: don't use both for the same offset.

## Open issues

- The black hole shader (`web/src/scenes/BlackHole.tsx`) works in linear colour and gamma-encodes
  at the end. Colour uniforms set with `THREE.Color.set()` are already linear; don't add another
  conversion, and don't remove the final `pow(col, 1/2.2)`.

See [PROGRESS.md](PROGRESS.md) for what is and isn't verified, and [ROADMAP.md](ROADMAP.md) for
next steps. The biggest unknowns are behaviour in real browsers and on datacenter IPs (see
COMPATIBILITY.md), and the untested macOS and Linux launchers.

## Release process

1. Bump the version in `package.json`, `server/config.js`, `launcher/package.json` and
   `CHANGELOG.md`.
2. Run the full test suite. Build the launcher. Run `smoke.mjs` against the unpacked, installed
   and portable builds, plus the proxy e2e tests against the portable build's server.
3. Write `SHA256SUMS.txt` for exactly the files you tested, then tag `vX.Y.Z` and attach those
   files to the GitHub release.

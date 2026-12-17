# Progress

The status of each part of the 3.1, 3.0 (Prima Lux) and 2.0 briefs. **Verified** means it was exercised by an automated
test or an observed run on 2026-12-16. **Built, not verified** means the code exists but nobody
has run it end to end.

## 3.1

| Area | Status | Evidence |
| --- | --- | --- |
| Remote access, paired devices only | Verified | Real `trycloudflare.com` tunnels from the launcher: an unpaired visitor got the pairing page (401) and the relay refused it; after the pairing link, example.com loaded through the proxy over the tunnel. Gate covered in `server.test.js` |
| Remote access, anyone with the link | Verified | Same tunnel: an unpaired visitor loaded example.com through the proxy; switching back to paired only restored the gate. Per-visitor rate limit in `server.test.js` |
| Remote access, own domain | Not verified | Needs a Cloudflare account and domain |
| cloudflared download check | Verified | SHA-256 matched the hash in the v2026.12.1 release notes |
| Lite mode | Verified (Chromium) | Forced on: no backdrop blur, no WebGL canvas, one video element holding a frame, no intro. The automatic detection's thresholds and the slow-frames switch weren't exercised on a weak device |
| Liquid glass | Verified (Chromium) | Screenshots of the home, search suggestions and Settings at 1440×900 |
| New mark and ignition intro | Verified (Chromium) | Icon rendered at 256 to 16 px on dark and light; intro frames captured at 0.5 to 1.1 s (short intro) |
| about:blank mode | Not built, on purpose | Shirasaya never disguises itself |

## 3.0

| Area | Status | Evidence |
| --- | --- | --- |
| Ray-traced black hole and four looks | Verified (Chromium, RTX 4070 SUPER) | Screenshots of all four looks at 1440×900 and a phone viewport; 60 fps (vsync) at 1080p and 4K measured with requestAnimationFrame over 300 frames |
| Singularity Studio | Verified (Chromium) | Opened and used in the browser; import validation unit-checked by `parseStudioFile` |
| Event Horizon intro and mark | Verified (Chromium) | Frame sequence reviewed; `app.spec.ts` intro tests |
| Shirasaya AI server | Verified against stand-ins | `tests/unit/ai.test.js`: streaming, refusals, keys kept server-side, origin and rate limits, against local servers speaking each provider's format |
| Shirasaya AI sidebar | Verified against a stand-in | Streaming, code highlighting, page summary of example.com and the not-set-up state, in Chromium. Prima Lux: the page-sharing prompt (nothing is sent before Send page text; Don't ask again holds), regenerate, edit and resend, search past chats and Markdown export, driven in Chromium against a local OpenAI-format stand-in |
| Shirasaya AI with a real provider | Not verified | No API key or local model server on the build machine |
| Access code removed | Verified | Unit, e2e and launcher smoke tests pass with the lock gone; Shirasaya opens straight to the home page |
| Phones through Tailscale | Not verified | Documented; Tailscale isn't installed on the build machine |
| Multi-server failover | Verified | `tests/e2e/failover.spec.ts`: the main relay's sockets are cut and the page loads through a backup |
| Download manager | Verified | Real downloads from python.org and codeload.github.com in Chromium |
| Video wallpapers | Verified (Chromium) | Listing and range requests in `server.test.js`; Gargantua and Blue Singularity played, the loop crossfade observed by seeking to the end, switching between them. Pausing while browsing is a prop condition and wasn't observed separately. Custom uploads weren't run |
| Home: wordmark, Orbital Dock, constellations, clock, immersive view | Verified (Chromium) | Screenshots at 1440×900 and 375×812; dock magnification; immersive view hides and restores on click and key |
| New mark and first-light intro | Verified (Chromium) | Frames captured at 0.5 to 3.4 s |
| Sites outside the directory | Verified (headless Chromium) | 12 sites, 10 loaded and rendered; see COMPATIBILITY.md |
| Launcher: welcome, update channels, reset, what's new | Verified | `launcher/test/smoke.mjs`. The experimental channel's GitHub query returned an empty list (the repository had no releases yet) |
| Launcher portable data folder | See release notes | Checked against the packaged portable exe at release time |
| Ultraviolet fallback | Not built, on purpose | Same rewriting approach as Scramjet; see COMPATIBILITY.md |
| Orbit, Spaces, Gravity, Time Capsule and the other secondary features in the brief | Not built | Split view, picture-in-picture, reader mode and workspaces from earlier releases remain |
| about:blank presentation | Not built, on purpose | Shirasaya never disguises itself |
| Sync accounts, Firefox and Safari | Not built / not tested | As in 2.0 |

## 2.0

| Area | Status | Evidence |
| --- | --- | --- |
| Failed-load diagnosis and automatic retry | Verified | `tests/e2e/reconnect.spec.ts`: idle drop, server restart, blocked relay (WebSocket refused), unreachable destination |
| IPv4-first relay resolution | Verified | Unit test checks `dns_result_order` and that private and loopback addresses are still refused |
| Home page per the 2.0 design | Verified | `app.spec.ts` home test; screenshot `docs/screenshots/home.png` compared with the design image |
| Scenes and crossfades | Verified (Chromium) | Horizon, Eclipse and the fallback scene observed in the browser; frame timing below |
| Cinematic intro and short version | Verified (Chromium) | Watched frame by frame in the browser pane; skip by key or click |
| Cursor effects | Partly verified | Stardust observed; the other seven modes were built but not reviewed one by one |
| Workspaces, split view, reading mode | Verified (Chromium) | Split view with Wikipedia and GitHub, click-to-focus between halves, reading mode on Wikipedia, all observed in the browser |
| Workspace cookie isolation | Built, not verified | Separate controller per workspace, like private tabs; no automated test that cookies stay apart |
| Picture-in-picture, per-site zoom | Built, not verified | Need a page with video, and a zoom check per browser |
| Theme Studio, Privacy Center, What's new, server dashboard | Partly verified | Theme Studio opened and used in the browser; the dashboard API is covered by a unit test; the other panels were not exercised by tests |
| Settings persistence | Verified | `app.spec.ts`: font setting survives reload and resets |
| Launcher 2.0 controls and crash recovery | Verified | `launcher/test/smoke.mjs` passed on the dev, unpacked and installed builds; the portable exe was launched and its 2.0.0 server answered |
| Launcher verified updates | Built, not verified | Needs a newer release than the running one to exist |
| macOS and Linux launcher | See release notes | Built and smoke-tested by `launcher.yml` on GitHub's runners only |
| Sync accounts | Not built | Needs a backend; see ROADMAP.md |
| about:blank presentation | Not built, on purpose | Shirasaya never disguises itself (CLAUDE.md, SECURITY.md) |
| Firefox and Safari | Not tested for 2.0 | Playwright's Firefox can't launch here; WebKit wasn't re-run for 2.0 |
| Public deployment | Not done | No hosting account or domain was provided |

### Frame timing (measured 2026-12-16)

Measured in Chromium (the Claude desktop app's built-in browser pane) on the development machine,
which has a 240 Hz display. Home page, Horizon scene, Balanced preset, 1179×1249 canvas. The tool
was `requestAnimationFrame` deltas over 180 frames, plus Long Animation Frame entries since load.

| | Average frame | 95th percentile | Frames over 20 ms | Long frames since load (intro included) |
| --- | --- | --- | --- | --- |
| Home, idle | 4.2 ms | 4.3 ms | 0 of 180 | 1 (54 ms, during startup) |

This is one machine with a fast GPU. Slower devices will differ; the adaptive resolution and
preset step-down exist for them, but weren't measured on low-end hardware.

## 1.0

| Area | Status | Evidence |
| --- | --- | --- |
| Scramjet proxy through Wisp relay | Verified | e2e test checks frames load via `/~/sj/`; 46 of 61 sites load (COMPATIBILITY.md) |
| Video through the proxy | Verified (YouTube, Twitch) | `compat-deep.spec.ts`: 12 s of YouTube playback, Twitch live player |
| Relay SSRF, port and origin protections | Verified | Unit tests against a real server (13 in 2.0) |
| Mobile layout | Verified (Pixel 7 emulation) | `tests/e2e/mobile.spec.ts`: no horizontal overflow, proxied page loads |
| Docker image | Verified in CI | CI builds it, runs it read-only with no capabilities, checks health, headers, app shell and non-root user |
| Compose + Caddy HTTPS | Built, not verified | Needs a server and domain |
| PWA install | Built, not verified | Install prompt not exercised in tests |
| Lighthouse | Not run | Lighthouse could not launch Chrome in this environment |
| Real-browser compatibility | Not measured | All site tests used headless Chromium |

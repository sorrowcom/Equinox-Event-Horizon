# Security

## Reporting a vulnerability

Please use GitHub's private vulnerability reporting: **Security → Report a vulnerability** on
this repository. Don't open a public issue for security problems. Include the steps to
reproduce and the version (`/api/health` shows it).

## What Shirasaya protects against

The main risk for a web proxy is becoming an open relay into networks it shouldn't reach, or a
tool for abusing third parties. Each protection below has an automated test in
`tests/unit/server.test.js`:

| Threat | Protection |
| --- | --- |
| SSRF into the host's network (127.0.0.1, 10/8, 192.168/16, 169.254.169.254 cloud metadata, `::1`, `0.0.0.0`) | The Wisp relay resolves DNS once, checks the resolved IP, then connects to that IP. Private, loopback and link-local ranges are refused. |
| DNS rebinding | Same as above: the checked IP is the one connected to, so a second lookup can't change it. |
| Using the relay for SMTP, SSH or other protocols | The destination port must be in `SHIRASAYA_ALLOWED_PORTS` (default 80 and 443). |
| UDP tunnelling | UDP streams are disabled. |
| Other websites driving the relay from a visitor's browser | WebSocket upgrades need an `Origin` equal to the request's own host, `SHIRASAYA_PUBLIC_URL`, or an exact origin in `SHIRASAYA_ALLOWED_ORIGINS` (for failover between servers you run). Wildcards and non-HTTPS origins other than localhost are dropped, so the list can't open the relay to every site. Tested in `tests/unit/server.test.js`. |
| Spending the operator's AI quota | AI keys live only in server environment variables; `/api/ai/models` returns model names only. `/api/ai/chat` accepts same-origin requests only, limits each visitor (`SHIRASAYA_AI_RATE_PER_MIN`), caps reply length and conversation size, and accepts only models the server lists. Page text is sent only when the user chooses Summarize this page, and is marked as content, not instructions. Tested in `tests/unit/ai.test.js` against local stand-in providers. |
| Strangers using a server you share from your own PC | Shirasaya has no user password. Anyone who can reach the server can use it, within the relay limits above. Shirasaya Launcher listens only on this computer unless you turn on local network listening or add an HTTPS address; a Tailscale address is reachable only by your own signed-in devices. |
| Strangers using remote access (the launcher's Cloudflare tunnel) | A tunnel address is public, so the launcher always starts the server with a 64-character random pairing key (`SHIRASAYA_REMOTE_KEY`, kept in its own file, never in settings backups). Any request carrying Cloudflare's `CF-Connecting-IP` header, which Cloudflare sets and a visitor can't remove, needs a pairing cookie: pages get a "private" notice, the API 401, and relay upgrades are refused. A device pairs by opening `/pair#<key>`; the key is in the URL fragment, so it never reaches server logs. The cookie holds an HMAC of the key, not the key; it is `HttpOnly`, `Secure` and `SameSite=Lax`. Pairing attempts are limited to 10 a minute per device. "Unpair all devices" makes a new key. Requests on this computer or the local network are unaffected. Tested in `tests/unit/server.test.js` and end to end through a real quick tunnel. cloudflared is downloaded from Cloudflare's GitHub releases and kept only if its SHA-256 matches the one in that release's notes. |
| Public remote access (opt-in) | In the launcher, "Who can use it: Anyone with the address" starts the server with `SHIRASAYA_REMOTE_OPEN=true`, which turns pairing off for the tunnel. The launcher asks for confirmation first and says what it means. Everything else in this table still applies to public visitors: private and local addresses are blocked, only web ports are allowed, and each visitor is rate limited by their own address. Off by default. Tested in `server.test.js` and through a real quick tunnel. |
| Your own domain's tunnel token | Stored in its own file in the launcher's data folder (never in settings or backups), passed to cloudflared in the `TUNNEL_TOKEN` environment variable rather than on the command line, and never shown again after you paste it. |
| Remote visitors sharing one rate limit | Through the tunnel every request comes from cloudflared on this computer, so when remote access is configured and the request comes from loopback, `CF-Connecting-IP` is used as the visitor's address for rate and socket limits. |
| A backup relay seeing your traffic | Backups are only ones the operator lists in `SHIRASAYA_RELAYS` or the user adds in the Connection Center. Shirasaya never discovers relays on its own. A backup relay sees the sites visited through it, like the main one. |
| Resource exhaustion | Per-IP and total socket caps, a per-socket stream cap, a per-IP HTTP rate limit, idle timeouts, and header and request timeouts. |
| Spoofed client IPs behind a reverse proxy | With `SHIRASAYA_TRUST_PROXY=true`, only the last `X-Forwarded-For` entry (added by your proxy) is used. |
| Admin API exposure | `/api/admin/stats` is disabled unless a token of 24+ characters is set. It takes Bearer auth only (no cookies), with constant-time comparison. |
| Serving arbitrary files from `node_modules` | Only seven named Scramjet runtime files are served, each by an explicit allow-list. |
| XSS and clickjacking of the Shirasaya UI | A strict Content-Security-Policy, `frame-ancestors 'self'`, `X-Content-Type-Options`, `Referrer-Policy: no-referrer`, COOP, a restrictive `Permissions-Policy`, and HSTS over HTTPS. |
| Rebinding to an unroutable or unexpected address family | The relay resolves with `dns_result_order: ipv4first` (one address per lookup); the private-address check runs on the chosen address either way. Tested in `server.test.js`. |
| Malicious theme or workspace files | Imports are size-capped (64 KB themes, 256 KB workspaces), parsed as JSON only, and every value is checked against a fixed list of keys, hex colours, enums, numeric ranges and `http(s)` URLs. Unknown keys are dropped. No file can run code or inject CSS. |
| The server's own outbound requests | Besides the relay, the server contacts only fixed hosts: DuckDuckGo for address bar suggestions (`/api/suggest`) and Open-Meteo for the weather widget (`/api/weather`). The visitor supplies only the search text or a place name; the weather route accepts letters, digits, spaces and `.,'()-` up to 80 characters, so it can't be pointed at another address. Answers are cached. Tested in `server.test.js`. |
| Leaking browsing history from the server | At the default `warn` log level, no request URLs or destinations are logged. Authorization and cookie headers are redacted. |

The launcher starts its server with a fresh random admin token on each run, and binds to
`127.0.0.1` unless you choose to listen on the local network. The in-app server dashboard keeps
that token in memory only, while its panel is open. The dashboard's history holds counts
(connections, requests, CPU, memory), never addresses or URLs, and a unit test checks that
loopback addresses never appear in the stats.

The launcher's "Download and verify" only accepts files under
`https://github.com/sorrowcom/Equinox-Event-Horizon/releases/download/`. It keeps a file only when its SHA-256
matches the release's `SHA256SUMS`, and it never runs what it downloads.

## What Shirasaya does not protect against

- **It is not an anonymity tool.** Sites see the server's IP. The hosting provider can see
  connection metadata. Anyone watching the network can see that you connect to the Shirasaya server.
- **The server operator can see traffic.** Scramjet rewrites pages in your browser, but the relay
  carries the TLS connections to sites. A malicious operator could run modified code. Only use
  instances you trust, or run your own.
- **Proxied pages share Shirasaya's origin.** Scramjet isolates sites from one another as far as it
  can, but all of them run on one origin. Don't use Shirasaya for banking or other high-value
  accounts.
- **Private tabs** only keep history and cookies off your device. They don't hide anything from
  the server or the network.
- **Workspaces with separate cookies** keep sign-ins apart, but site local storage and IndexedDB
  are still shared per site across all tabs, because Scramjet scopes storage per site, not per
  controller.
- **No about:blank cloaking.** Shirasaya never disguises itself as another site or hides in an
  about:blank page. Nothing in it is meant to get around network or administrator monitoring.

## Dependencies

- `npm audit --omit=dev` runs in CI and fails on high-severity advisories. On 2026-12-16 it
  reported 0 vulnerabilities.
- Dependabot opens weekly update PRs for npm (app and launcher), GitHub Actions and the Docker base
  image.
- Runtime dependencies are limited to Fastify, @fastify/static, and Mercury Workshop's Scramjet,
  libcurl-transport and wisp-js.

## Supported versions

Only the latest release gets security fixes.

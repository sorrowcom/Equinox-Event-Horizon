# Deploying Shirasaya

Shirasaya is one Node process. It serves the web app and the `/wisp/` WebSocket relay that Scramjet
tunnels through. Anything that runs a long-lived Node 24+ process and passes WebSockets
can host it.

> **Status:** Shirasaya has not been deployed publicly by the project. No domain or hosted instance
> exists. The Docker image is built and smoke-tested in CI (`.github/workflows/ci.yml`). The
> compose and Caddy setup below has not been run end to end by the maintainers.

## Use it from any network (Cloudflare Tunnel)

Shirasaya Launcher, Use Shirasaya anywhere, turns on a Cloudflare Tunnel: an outbound connection from
your PC to Cloudflare that gives it a public HTTPS address. No router, port forwarding or
firewall changes are needed, and devices on any network can reach it.

1. Turn on Use Shirasaya anywhere. The first time, the launcher downloads `cloudflared` (about
   56 MB) from Cloudflare's GitHub releases and checks its SHA-256 against the release notes.
2. A `https://<random-words>.trycloudflare.com` address appears. It changes each time the tunnel
   starts. Quick tunnels are Cloudflare's free testing service with no uptime guarantee.
3. **Paired devices only** (default): copy the pairing link and open it on each device. It sets a
   cookie on that device; other visitors get a pairing page and cannot open the relay. The key is
   in the link's `#fragment`, so it never appears in requests or logs. Unpair all devices
   replaces the key.
4. **Anyone with the link** (opt-in): no pairing. Anyone who has or guesses the address can use
   Shirasaya, and all of their browsing goes through your PC and your internet connection; you are
   responsible for it. Per-visitor rate and connection limits still apply.

### Your own domain

1. Buy a domain (for example at Cloudflare Registrar or Porkbun) and add it to Cloudflare.
2. In the Cloudflare dashboard, Zero Trust, Networks, Tunnels, create a tunnel. Add a public
   hostname (for example `shirasaya.example.org`) pointing to `http://localhost:PORT`, using the
   launcher's port.
3. In the launcher, Address, My own domain: paste the domain and the tunnel token. The token is
   kept in the launcher's data folder, not in settings or backups.

This mode has not been tested (it needs a Cloudflare account and domain).

## Use it on your own devices, served from your PC

Shirasaya Launcher can serve Shirasaya from your PC to your phone, tablet or other computers, so all
of their browsing through Shirasaya goes through your PC.

1. Browsers only run the proxy over HTTPS (or on localhost). The simplest way to give your PC an
   HTTPS address that only your own devices can reach is [Tailscale](https://tailscale.com): install it
   on the PC and each device, signed in to the same account.
2. On the PC, run `tailscale serve --bg 8080` (use the port the launcher shows). It prints an
   address like `https://my-pc.example.ts.net`.
3. Paste that address into the launcher's Settings under HTTPS address. The launcher restarts the
   server.
4. On each device, open the HTTPS address.

There is no password: anyone who can reach the address can use Shirasaya through your PC. A
Tailscale address is only reachable by devices signed in to your Tailscale account; a local
network address is reachable by everyone on that network.

"Listen on the local network" also works, but over plain `http://192.168...` addresses other
devices only see the page; the proxy needs HTTPS. Either way, sites see your PC's internet
connection, and your network and internet provider can still see that traffic.

## Before you host it: check your provider's rules

A web proxy relays traffic to third-party sites from your server's IP address. Abuse reports
about that traffic will go to you and your provider. **Read your provider's acceptable use policy
first, and ask their support if it's unclear.** Here is what we found in December 2026:

| Provider | What their policy says | Fit |
| --- | --- | --- |
| [Railway](https://railway.com/legal/fair-use) | Prohibits "operating proxies or anonymization services" | Not allowed |
| [Vercel](https://vercel.com/legal/acceptable-use-policy) | Prohibits proxying and acting as a VPN. It is also serverless, with no long-lived WebSockets | Not allowed |
| Heroku | Its [2020 AUP](https://www.heroku.com/policy/20200528-aup/) barred open proxies and other proxy services | Assume not allowed |
| [Render](https://render.com/acceptable-use), [Fly.io](https://fly.io/legal/acceptable-use-policy) | Proxy rules could not be confirmed from their published pages | Ask support first |
| VPS (e.g. [Hetzner](https://www.hetzner.com/legal/terms-and-conditions), [DigitalOcean](https://www.digitalocean.com/legal/acceptable-use-policy)) | General abuse clauses. Hetzner forbids endangering third-party networks | Usually the best fit. Confirm with support |

Shirasaya's built-in limits help keep a deployment from becoming an open relay. Only ports 80 and
443 are reachable. Private, loopback, link-local and metadata addresses are blocked after DNS
resolution. Connections, streams and request rates are capped per IP. Even so, you are the
operator, and abuse handling is your job.

## Option A: a VPS with Docker Compose (recommended)

You need a Linux server with Docker, and a domain whose A/AAAA record points at it.

```sh
git clone https://github.com/<you>/Shirasaya.git && cd Shirasaya
cp .env.example .env          # set SHIRASAYA_DOMAIN; optionally SHIRASAYA_ADMIN_TOKEN
docker compose up -d --build
```

Caddy obtains a Let's Encrypt certificate for `SHIRASAYA_DOMAIN`, redirects HTTP to HTTPS and
forwards WebSockets. The Shirasaya container runs as an unprivileged user with a read-only
filesystem and no Linux capabilities.

Check it:

```sh
curl https://your-domain/api/health
docker compose logs -f equinox
```

Update it:

```sh
git pull && docker compose up -d --build
```

## Option B: plain Node behind your own reverse proxy

```sh
npm ci && npm run build && npm prune --omit=dev
NODE_ENV=production SHIRASAYA_TRUST_PROXY=true SHIRASAYA_PUBLIC_URL=https://your-domain node server/index.js
```

Run it under systemd, pm2 or similar. In front of it, nginx must pass WebSocket upgrades on
`/wisp/`:

```nginx
location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 600s;
}
```

## HTTPS is required in practice

Service workers, which Scramjet depends on, only run in a secure context: HTTPS, or `localhost`.
Opened over plain HTTP from another machine, `http://192.168.x.x:8080` will not proxy anything.
The app explains this on screen. For LAN use, put a TLS proxy in front, or use the launcher on
each machine.

## Configuration

Every option is listed with comments in [`.env.example`](../.env.example). The ones that matter
most:

| Variable | Default | Notes |
| --- | --- | --- |
| `SHIRASAYA_TRUST_PROXY` | `false` | Turn on only when **exactly one** proxy is in front. Shirasaya uses the last `X-Forwarded-For` entry. |
| `SHIRASAYA_PUBLIC_URL` | empty | WebSocket upgrades must come from this origin or the request's own host. |
| `SHIRASAYA_ALLOWED_ORIGINS` | empty | Other Shirasaya sites (exact origins, comma-separated) whose visitors may use this relay as a backup. `*` is ignored. |
| `SHIRASAYA_RELAYS` | empty | Backup relays (`wss://.../wisp/`, up to 8) offered to visitors. Each must list this site in its own `SHIRASAYA_ALLOWED_ORIGINS`. |
| `SHIRASAYA_ADMIN_TOKEN` | empty | Enables `/api/admin/stats` (Bearer auth). Needs at least 24 characters. |
| `SHIRASAYA_MAX_SOCKETS_PER_IP` | `12` | Simultaneous relay connections per client IP. |
| `SHIRASAYA_HTTP_RATE_PER_MIN` | `2400` | Per IP. Raise it if many users share one NAT. |
| `SHIRASAYA_ALLOWED_PORTS` | `80,443` | Destination ports the relay may connect to. |
| `SHIRASAYA_BLOCKED_HOSTS` | empty | Extra destination hostnames to refuse. |
| `SHIRASAYA_WALLPAPERS` | `./wallpapers` | Folder of wallpaper videos and images offered on the home page. |
| `SHIRASAYA_REMOTE_KEY` | empty | Pairing key (32+ characters) for visitors arriving through a Cloudflare Tunnel. Set by the launcher. |
| `SHIRASAYA_REMOTE_OPEN` | `false` | Lets tunnel visitors in without pairing. Per-visitor limits use `CF-Connecting-IP`. |

## Wallpapers

The home page plays any MP4, WebM or image file in the wallpapers folder (`./wallpapers` next to
the server, or `SHIRASAYA_WALLPAPERS`; Shirasaya Launcher uses a `wallpapers` folder in its data
folder and has a button that opens it). Files with the same name and different extensions
become one wallpaper: `shirasaya.webm`, `shirasaya.mp4` and `shirasaya.jpg` give a WebM and an
MP4 to pick from, with the JPEG as the still used for data saver, Lite mode, reduced motion and
videos the browser can't decode. `shirasaya`, `gargantua` and `blue-singularity` get those names
in the Workshop; other files are named after their file name. `shirasaya` is the default; when the
server doesn't have it, the home page shows the rendered black hole. H.265 (HEVC) MP4s don't play
in Chrome or Edge on many PCs: use H.264 or VP9.

No videos ship with Shirasaya. Only add files you have the right to use, and remember everyone
who can reach your server can download them. H.264 1080p at a few Mbit/s loops smoothly in
every browser Shirasaya supports; much larger files cost your users bandwidth on every visit.

## Shirasaya AI

The AI sidebar (Alt+I) is off until the server has a provider. Keys stay on the server; the
browser only ever sees model names.

| Variable | Default | Meaning |
| --- | --- | --- |
| `SHIRASAYA_AI_ANTHROPIC_KEY` | empty | Anthropic API key. Turns on Claude models. |
| `SHIRASAYA_AI_ANTHROPIC_MODELS` | `claude-opus-5-5,claude-sonnet-5-5,claude-haiku-5-5` | Models offered, in order. |
| `SHIRASAYA_AI_OPENAI_URL` | empty | An OpenAI-compatible server, for example Ollama at `http://127.0.0.1:11434/v1`. |
| `SHIRASAYA_AI_OPENAI_MODELS` | empty | Its model names, for example `llama3.2`. |
| `SHIRASAYA_AI_OPENAI_KEY` | empty | Its key, if it needs one. |
| `SHIRASAYA_AI_RATE_PER_MIN` | `12` | Messages per minute per visitor. |
| `SHIRASAYA_AI_MAX_TOKENS` | `8000` | Longest reply. |
| `SHIRASAYA_AI_EFFORT` | `low` | Claude effort level (`low`, `medium`, `high`). |

Every message a visitor sends is billed to the key you configure, so on a shared server keep
it on a private address and the rate limit low. Claude Opus 5.5 and Sonnet 5.5 requests turn on the
API's server-side refusal fallback, so a request one model declines can be answered by another.

## Health and monitoring

- `GET /api/health` returns `{ ok, version, uptime, bootId }`, with no authentication. Use it for
  load balancers and uptime checks. The Docker `HEALTHCHECK` uses it.
- `GET /api/admin/stats` (with `Authorization: Bearer <token>`) returns connections, memory, CPU
  and uptime.
- At the default `warn` level, logs contain no request URLs or destinations.

## What a deployment does not give your users

Shirasaya doesn't make anyone anonymous. Sites see your server's IP address. Your hosting provider
can see connection metadata. Network administrators can see that users connect to your domain.
Say so on any page where you advertise your instance.

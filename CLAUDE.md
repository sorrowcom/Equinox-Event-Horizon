# Shirasaya: notes for AI coding agents

Read HANDOFF.md first. It covers the layout, the commands and the known traps.

## Rules for this project

- **Honesty is a product requirement.** Never claim a site works unless a test showed it. Never
  present private tabs or the proxy as anonymity. Never add about:blank cloaking or anything
  that disguises Shirasaya as another site. Compatibility labels come only from
  `web/src/data/compat.json`, which is produced by `scripts/compat-merge.js`.
- **Never weaken the relay's protections** (allowed ports, private-IP blocking, Origin checks,
  limits) without a matching change to `tests/unit/server.test.js` and SECURITY.md.
- **Performance and test numbers in docs must come from real runs.** Say how they were measured.
- **Never commit secrets.** `.env*` is ignored except `.env.example`. The launcher generates its
  admin token at runtime.

## Style

- TypeScript strict, tabs, double quotes. Tailwind 4 tokens live in `web/src/styles.css` (`@theme`).
- Motion: tokens in `web/src/lib/motion.ts`. Respect `prefers-reduced-motion` and the in-app
  reduced-motion setting.
- UI copy: sentence case, plain verbs, no emoji. Errors say what happened and what to do next.

## Before you finish

```powershell
npm run typecheck; npm run build; npm run test:unit
npx playwright test --project=chromium --project=mobile
```

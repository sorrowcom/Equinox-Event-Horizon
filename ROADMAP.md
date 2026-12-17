# Roadmap

Ideas for after 2.0, roughly in priority order. Nothing here is promised.

## Next
- **Compatibility in a real browser.** Re-run the suite with headed Chrome and Firefox, and from
  a datacenter IP, to measure how much the headless results understate or overstate.
- **Fix the blank pages on X, Threads and Instagram.** Find out whether the cause is in Scramjet or
  in Shirasaya's frame handling, and report upstream if it's Scramjet.
- **Downloads.** Route site-initiated downloads through the proxy and add a real downloads panel.
  Today the panel explains why downloads aren't supported.
- **Live tab audio indicator** that follows media playback rather than updating on page load.
- **Per-workspace site storage.** Separate cookies already work; localStorage and IndexedDB are
  still shared per site, pending storage isolation in Scramjet.
- **Optional sync accounts** for settings, bookmarks and workspaces across devices. Not built in
  2.0: it needs a storage backend and an account system that operators would have to run.
- **Firefox and Safari animation QA.** 2.0's motion was profiled in Chromium only.
- **Signed launcher builds** for Windows (Authenticode) and macOS (notarisation), to remove
  SmartScreen and Gatekeeper warnings.

## Later
- Test the macOS and Linux launcher builds on real machines.
- Lighthouse runs in CI, so performance regressions are caught automatically.
- More languages for the interface.
- Optional authentication (a password or invite links) for operators running private instances.
- Per-instance branding for operators, kept clearly separate from the Shirasaya name.

## Not planned
- **about:blank or tab "cloaking," and disguising Shirasaya as another website.** Shirasaya always
  presents itself honestly.
- Features that market the proxy as anonymous or as a way to evade monitoring.

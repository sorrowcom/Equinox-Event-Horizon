// Renders the Equinox mark to PNG icons (PWA, Apple touch, launcher) with headless Chromium.
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";

const svg = readFileSync("web/public/favicon.svg", "utf8");
// Maskable icons need the mark inside the central 80% safe zone.
const maskable = svg.replace('<rect width="64" height="64" rx="14" fill="#000"/>', '<rect width="64" height="64" fill="#000"/>').replace("<circle", '<g transform="translate(6.4 6.4) scale(0.8)"><circle').replace("</svg>", "</g></svg>");
const targets = [
	["web/public/icons/icon-192.png", 192, svg],
	["web/public/icons/icon-512.png", 512, svg],
	["web/public/icons/icon-maskable-512.png", 512, maskable],
	["web/public/icons/apple-touch-icon.png", 180, maskable],
	["launcher/build/icon.png", 1024, svg],
];
mkdirSync("web/public/icons", { recursive: true });
mkdirSync("launcher/build", { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage();
for (const [out, size, src] of targets) {
	await page.setViewportSize({ width: size, height: size });
	await page.setContent(`<html><body style="margin:0;background:transparent">${src.replace("<svg ", `<svg width="${size}" height="${size}" `)}</body></html>`);
	await page.screenshot({ path: out, omitBackground: true });
	console.log("wrote", out);
}
await browser.close();

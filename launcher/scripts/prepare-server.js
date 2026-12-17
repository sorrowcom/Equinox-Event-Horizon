// Assembles launcher/resources/server: the Shirasaya server, the built web app and production
// dependencies only. The launcher runs it with Electron's bundled Node, so users need no Node.
const { execSync } = require("node:child_process");
const { cpSync, rmSync, mkdirSync, existsSync } = require("node:fs");
const { join } = require("node:path");

const root = join(__dirname, "..", "..");
const out = join(__dirname, "..", "resources", "server");
const run = (cmd, cwd) => execSync(cmd, { cwd, stdio: "inherit" });

if (!existsSync(join(root, "dist", "index.html"))) run("npm run build", root);
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const f of ["server", "dist", "package.json", "package-lock.json", "LICENSE"]) {
	if (existsSync(join(root, f))) cpSync(join(root, f), join(out, f), { recursive: true });
}
run("npm ci --omit=dev --no-audit --no-fund --ignore-scripts", out);
rmSync(join(out, "package-lock.json"), { force: true });
console.log(`Server bundle ready at ${out}`);

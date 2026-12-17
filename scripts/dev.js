// Runs the Shirasaya backend (port 8081) and the Vite dev server (port 5173) together.
import { spawn } from "node:child_process";

const opts = { stdio: "inherit", shell: process.platform === "win32" };
const backend = spawn("node", ["server/index.js"], { ...opts, env: { ...process.env, PORT: "8081", HOST: "127.0.0.1" } });
const vite = spawn("npx", ["vite"], opts);
const stop = () => {
	backend.kill();
	vite.kill();
	process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
backend.on("exit", (c) => c && console.error(`backend exited with ${c}`));

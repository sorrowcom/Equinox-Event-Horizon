import { defineConfig, devices } from "@playwright/test";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Chromium cancels downloads whose save path passes Windows' 260-character limit, and artifacts
// (including downloads) live under outputDir. Deep checkouts on Windows use a short temp folder.
const outputDir = process.env.SHIRASAYA_TEST_OUTPUT || (process.platform === "win32" && process.cwd().length > 120 ? join(tmpdir(), "eqx-pw") : "test-results");

const PORT = Number(process.env.SHIRASAYA_TEST_PORT || 8099);

export default defineConfig({
	testDir: "tests/e2e",
	outputDir,
	timeout: 60_000,
	retries: process.env.CI ? 1 : 0,
	reporter: [["list"]],
	use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
	webServer: {
		command: "node server/index.js",
		env: { PORT: String(PORT), HOST: "127.0.0.1", SHIRASAYA_LOG_LEVEL: "silent", SHIRASAYA_HTTP_RATE_PER_MIN: "100000" },
		url: `http://localhost:${PORT}/api/health`,
		reuseExistingServer: !process.env.CI,
	},
	projects: [
		{ name: "chromium", use: { ...devices["Desktop Chrome"] }, testIgnore: /compat|mobile/ },
		{ name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /mobile/ },
		{ name: "compat", use: { ...devices["Desktop Chrome"] }, testMatch: /compat/ },
	],
});

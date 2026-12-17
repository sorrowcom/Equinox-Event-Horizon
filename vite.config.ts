import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const backend = `http://127.0.0.1:${process.env.SHIRASAYA_BACKEND_PORT || 8081}`;

export default defineConfig({
	root: "web",
	publicDir: "public",
	plugins: [react(), tailwindcss()],
	define: { __APP_VERSION__: JSON.stringify(process.env.npm_package_version || "1.0.0") },
	build: {
		outDir: "../dist",
		emptyOutDir: true,
		target: "es2022",
		sourcemap: false,
		chunkSizeWarningLimit: 900,
		rolldownOptions: {
			output: {
				advancedChunks: {
					groups: [
						{ name: "three", test: /node_modules[\\/](three|@react-three)/ },
						{ name: "motion", test: /node_modules[\\/](motion|framer-motion|motion-dom|motion-utils|gsap)/ },
						{ name: "react", test: /node_modules[\\/](react|react-dom|scheduler|zustand)[\\/]/ },
					],
				},
			},
		},
	},
	server: {
		port: 5173,
		proxy: {
			"/api": backend,
			"/scram": backend,
			"/controller": backend,
			"/scramutils": backend,
			"/libcurl": backend,
			"/wisp/": { target: backend.replace("http", "ws"), ws: true, changeOrigin: false },
		},
	},
});

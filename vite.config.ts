import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

/**
 * eShoe sends no CORS headers, so the browser cannot call it directly. Both
 * the JSON API and the public pages are proxied under the same origin here,
 * exactly as the Windows client reaches them over the network.
 */
const eshoeProxy = {
  "/eshoe-api": {
    target: "https://nhpa-eshoe.com",
    changeOrigin: true,
    rewrite: (path: string) => path.replace(/^\/eshoe-api/, "/api"),
  },
  "/eshoe-web": {
    target: "https://www.nhpa-eshoe.com",
    changeOrigin: true,
    rewrite: (path: string) => path.replace(/^\/eshoe-web/, ""),
  },
};

export default defineConfig({
  plugins: [react()],
  server: { host: true, port: 3100, proxy: eshoeProxy },
  preview: { host: true, port: 3100, proxy: eshoeProxy },
});

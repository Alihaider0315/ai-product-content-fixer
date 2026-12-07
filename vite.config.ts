import { vitePlugin as remix } from "@remix-run/dev";
import { defineConfig } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";

if (
  process.env.HOST &&
  (!process.env.SHOPIFY_APP_URL || process.env.SHOPIFY_APP_URL === process.env.HOST)
) {
  process.env.SHOPIFY_APP_URL = process.env.HOST;
  delete process.env.HOST;
}

const host = new URL(process.env.SHOPIFY_APP_URL || "http://localhost").hostname;

let hmrConfig;
if (host === "localhost") {
  hmrConfig = { protocol: "ws", host: "localhost", port: 64999, clientPort: 64999 };
} else {
  hmrConfig = { protocol: "wss", host, port: parseInt(process.env.FRONTEND_PORT!) || 8002, clientPort: 443 };
}

export default defineConfig({
  plugins: [remix({ ignoredRouteFiles: ["**/.*"] }), tsconfigPaths()],
  build: {
    assetsInlineLimit: 0,
    // Vite 7+ defaults to lightningcss for CSS minification, which cannot parse
    // Polaris's custom-media rules (e.g. "@media (--p-breakpoints-md-up) and print").
    // esbuild minifies the same CSS without choking on those rules.
    cssMinify: "esbuild",
  },
  server: {
    allowedHosts: [host],
    cors: { preflightContinue: true },
    port: Number(process.env.PORT || 3000),
    hmr: hmrConfig,
    fs: { allow: ["app", "node_modules"] },
  },
});

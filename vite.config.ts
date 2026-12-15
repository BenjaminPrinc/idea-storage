import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

// Relative base + hash routing: the build runs under any path (local preview,
// GitHub Pages project site, custom domain) without configuration.
const jsx = { runtime: "automatic", importSource: "hono/jsx/dom" } as const;

export default defineConfig({
  base: "./",
  oxc: { jsx },
  // The dependency scan of the dev server has its own transform options.
  optimizeDeps: { rolldownOptions: { transform: { jsx } } },
  plugins: [
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.ico", "favicon.svg", "apple-touch-icon-180x180.png"],
      manifest: {
        name: "IdeaStorage",
        short_name: "IdeaStorage",
        description: "Business-Ideen strukturiert erfassen, bewerten und als Datei weitergeben.",
        lang: "de",
        start_url: "./",
        scope: "./",
        display: "standalone",
        background_color: "#f6f5f1",
        theme_color: "#f6f5f1",
        icons: [
          { src: "pwa-64x64.png", sizes: "64x64", type: "image/png" },
          { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
          { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
          {
            src: "maskable-icon-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,ico,webmanifest}"],
      },
    }),
  ],
});

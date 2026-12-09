import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  server: {
    allowedHosts: ["asus.tail4fb972.ts.net"],
    // Playwright profiles and screenshots land here during evaluation runs; a
    // locked Chromium SQLite file kills the watcher, so keep the tree out.
    watch: { ignored: ["**/reports/**"] }
  },
  preview: {
    allowedHosts: ["asus.tail4fb972.ts.net"]
  },
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg"],
      manifest: {
        name: "WebMPC",
        lang: "ja",
        short_name: "WebMPC",
        description: "ローカルファーストのブラウザ MPC サンプラー",
        start_url: "/",
        scope: "/",
        theme_color: "#fef7ff",
        background_color: "#fef7ff",
        display: "standalone",
        icons: [
          {
            src: "/icons/icon-192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any"
          },
          {
            src: "/icons/icon-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any"
          },
          {
            src: "/icons/icon-maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable"
          },
          {
            src: "/favicon.svg",
            sizes: "any",
            type: "image/svg+xml",
            purpose: "any"
          }
        ]
      }
    })
  ]
});

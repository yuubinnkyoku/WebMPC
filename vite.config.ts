import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";

/**
 * The stylesheet is a render-blocking request of its own: on a 400 kbps link the
 * browser spends a further round trip before it paints anything, which showed up
 * as a 1.5 s blank gate even though the boot shell had already been parsed.
 * Inlining it into the document removes that round trip; gzip absorbs the size.
 */
function inlineStylesheet(): Plugin {
  return {
    name: "webmpc-inline-stylesheet",
    apply: "build",
    enforce: "post",
    transformIndexHtml: {
      order: "post",
      handler(html, context) {
        if (!context.bundle) return html;
        for (const [fileName, output] of Object.entries(context.bundle)) {
          if (output.type !== "asset" || !fileName.endsWith(".css")) continue;
          const link = new RegExp(`<link[^>]*href="[^"]*${fileName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]*>`);
          if (typeof output.source !== "string" || !link.test(html)) continue;
          const css = output.source;
          html = html.replace(link, () => `<style>${css}</style>`);
          delete context.bundle[fileName];
        }
        return html;
      }
    }
  };
}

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
    inlineStylesheet(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg", "icons/apple-touch-icon-180.png"],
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

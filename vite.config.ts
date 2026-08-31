import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import path from "node:path";
import fs from "node:fs";

function vercelStaticHtmlPlugin() {
  return {
    name: "vercel-static-html-plugin",
    closeBundle() {
      try {
        const clientDir = path.resolve(process.cwd(), "dist/client");
        const assetsDir = path.join(clientDir, "assets");
        const rootIndexHtmlPath = path.resolve(process.cwd(), "index.html");

        if (!fs.existsSync(rootIndexHtmlPath) || !fs.existsSync(assetsDir)) {
          return;
        }

        const assets = fs.readdirSync(assetsDir);
        const cssFile = assets.find((f) => f.startsWith("styles-") && f.endsWith(".css"));
        const jsEntry = assets.find((f) => f.startsWith("index-") && f.endsWith(".js"));

        let html = fs.readFileSync(rootIndexHtmlPath, "utf-8");

        if (cssFile && !html.includes(cssFile)) {
          html = html.replace(
            "</head>",
            `  <link rel="stylesheet" href="/assets/${cssFile}">\n  </head>`,
          );
        }

        if (jsEntry) {
          html = html.replace(
            /<script type="module" src="\/src\/main\.tsx"><\/script>/,
            `<script type="module" src="/assets/${jsEntry}"></script>`,
          );
        }

        fs.writeFileSync(path.join(clientDir, "index.html"), html, "utf-8");
        fs.writeFileSync(path.resolve(process.cwd(), "dist/index.html"), html, "utf-8");
      } catch (err) {
        console.warn("[vercelStaticHtmlPlugin] Warning:", err);
      }
    },
  };
}

export default defineConfig({
  plugins: [tanstackStart(), react(), tailwindcss(), vercelStaticHtmlPlugin()],
  resolve: {
    tsconfigPaths: true,
    alias: {
      "@": path.resolve(process.cwd(), "./src"),
      "node:async_hooks": path.resolve(process.cwd(), "./src/lib/async-local-storage-polyfill.ts"),
      async_hooks: path.resolve(process.cwd(), "./src/lib/async-local-storage-polyfill.ts"),
    },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    sourcemap: false,
  },
  server: {
    host: "0.0.0.0",
    port: 3000,
    strictPort: true,
  },
  preview: {
    host: "0.0.0.0",
    port: 3000,
  },
});

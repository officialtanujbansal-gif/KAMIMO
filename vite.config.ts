import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import path from "node:path";

export default defineConfig({
  plugins: [
    tanstackStart(),
    tanstackRouter({
      target: "react",
      autoCodeSplitting: true,
      routesDirectory: "src/routes",
      generatedRouteTree: "src/routeTree.gen.ts",
    }),
    react(),
    tailwindcss(),
  ],
  resolve: {
    tsconfigPaths: true,
    alias: {
      "@": path.resolve(process.cwd(), "./src"),
      "node:async_hooks": path.resolve(process.cwd(), "./src/lib/async-local-storage-polyfill.ts"),
      async_hooks: path.resolve(process.cwd(), "./src/lib/async-local-storage-polyfill.ts"),
      "@tanstack/react-start/server": path.resolve(
        process.cwd(),
        "./src/lib/start-server-polyfill.ts",
      ),
      "@tanstack/start-server-core": path.resolve(
        process.cwd(),
        "./src/lib/start-server-polyfill.ts",
      ),
      "#tanstack-start-entry": path.resolve(process.cwd(), "./src/start.ts"),
      "#tanstack-router-entry": path.resolve(process.cwd(), "./src/router.tsx"),
    },
  },
  optimizeDeps: {
    exclude: [
      "@tanstack/react-start",
      "@tanstack/react-start/server",
      "@tanstack/start-server-core",
    ],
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

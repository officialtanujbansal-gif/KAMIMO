import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import path from "node:path";
import fs from "node:fs";

function lucideDirectImportPlugin() {
  const iconMap = new Map<string, string>();
  let initialized = false;

  const ensureMap = () => {
    if (initialized) return;
    initialized = true;
    try {
      const entryPath = path.resolve(
        process.cwd(),
        "node_modules/lucide-react/dist/esm/lucide-react.js",
      );
      if (!fs.existsSync(entryPath)) return;
      const content = fs.readFileSync(entryPath, "utf-8");
      const re = /export\s*\{([^}]+)\}\s*from\s*['"]\.\/icons\/([^'"]+)['"]/g;
      let match: RegExpExecArray | null;
      while ((match = re.exec(content)) !== null) {
        const file = match[2];
        const names = match[1].split(",");
        for (const raw of names) {
          const asMatch = raw.trim().match(/^default\s+as\s+(\w+)$/);
          if (asMatch) {
            iconMap.set(asMatch[1], `lucide-react/dist/esm/icons/${file}`);
          }
        }
      }
    } catch {
      // Fallback safely to barrel imports if map cannot be built
    }
  };

  return {
    name: "lucide-direct-import-plugin",
    apply: "build" as const,
    enforce: "pre" as const,
    transform(code: string, id: string) {
      if (!code.includes("lucide-react") || id.includes("node_modules")) return null;
      if (!/\.[jt]sx?(\?|$)/.test(id)) return null;
      ensureMap();
      if (iconMap.size === 0) return null;

      let changed = false;
      const next = code.replace(
        /import\s*\{([^}]+)\}\s*from\s*['"]lucide-react['"]\s*;?/g,
        (full, specifiers: string) => {
          const direct: string[] = [];
          const fallback: string[] = [];
          for (const rawSpec of specifiers.split(",")) {
            const spec = rawSpec.trim();
            if (!spec) continue;
            if (/^type\s+/.test(spec)) {
              fallback.push(spec);
              continue;
            }
            const m = spec.match(/^(\w+)(?:\s+as\s+(\w+))?$/);
            if (!m) {
              fallback.push(spec);
              continue;
            }
            const imported = m[1];
            const local = m[2] || imported;
            const iconPath = iconMap.get(imported);
            if (iconPath) {
              direct.push(`import ${local} from "${iconPath}";`);
            } else {
              fallback.push(spec);
            }
          }
          if (direct.length === 0) return full;
          changed = true;
          if (fallback.length > 0) {
            direct.push(`import { ${fallback.join(", ")} } from "lucide-react";`);
          }
          return direct.join("\n");
        },
      );

      return changed ? { code: next, map: null } : null;
    },
  };
}

export default defineConfig({
  plugins: [
    lucideDirectImportPlugin(),
    tanstackRouter({
      target: "react",
      autoCodeSplitting: false,
      routesDirectory: "src/routes",
      generatedRouteTree: "src/routeTree.gen.ts",
    }),
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      "@": path.resolve(process.cwd(), "./src"),
      "node:async_hooks": path.resolve(process.cwd(), "./src/lib/async-local-storage-polyfill.ts"),
      async_hooks: path.resolve(process.cwd(), "./src/lib/async-local-storage-polyfill.ts"),
    },
  },
  build: {
    outDir: "dist/client",
    emptyOutDir: true,
    sourcemap: false,
    reportCompressedSize: false,
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          if (id.includes("/react/") || id.includes("/react-dom/") || id.includes("/scheduler/")) {
            return "vendor-react";
          }
          if (id.includes("@tanstack/")) return "vendor-tanstack";
          if (id.includes("@radix-ui/") || id.includes("cmdk") || id.includes("vaul")) {
            return "vendor-radix";
          }
          if (id.includes("pdfjs-dist")) return "vendor-pdfjs";
          if (id.includes("pdf-lib")) return "vendor-pdflib";
          if (id.includes("firebase") || id.includes("@firebase/")) return "vendor-firebase";
          if (id.includes("recharts")) return "vendor-charts";
          if (id.includes("three")) return "vendor-three";
          if (id.includes("mammoth")) return "vendor-mammoth";
          return undefined;
        },
      },
    },
  },
  server: {
    host: "0.0.0.0",
    port: 3000,
    strictPort: true,
    hmr: false,
    ws: false,
    allowedHosts: true,
  },
  preview: {
    host: "0.0.0.0",
    port: 3000,
    allowedHosts: true,
  },
});

// Bundles server.ts and copies the built web app. Run `bun run build` in the repo root first.
import { build } from "esbuild";
import { cpSync, rmSync } from "node:fs";

rmSync("dist", { recursive: true, force: true });
cpSync("../dist/client", "dist/client", { recursive: true });
await build({
  entryPoints: ["../server.ts"],
  outfile: "server-dist/server.mjs",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  external: ["vite"], // dev-only dynamic import
  nodePaths: ["../node_modules"],
  banner: {
    js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
  },
});

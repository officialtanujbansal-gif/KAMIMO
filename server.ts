import express from "express";
import fs from "node:fs";
import path from "node:path";
import { handleGeminiChat, handleGeminiTranscribe } from "./src/server/gemini.ts";
import { fetchYouTubePlaylistServer, fetchYouTubeVideoServer } from "./src/server/youtube.ts";

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === "production";

  app.use(express.json({ limit: "25mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      hasGeminiKey: Boolean(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY),
    });
  });

  app.get("/api/youtube/playlist", async (req, res) => {
    const list = typeof req.query.list === "string" ? req.query.list : "";
    const fetchAll = req.query.all !== "0" && req.query.all !== "false";
    if (!list.trim()) {
      res.status(400).json({ playlist: null, items: [], error: "Missing playlist ID (list)" });
      return;
    }
    try {
      const result = await fetchYouTubePlaylistServer(list, fetchAll);
      res.json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to fetch playlist";
      res.status(500).json({ playlist: null, items: [], error: message });
    }
  });

  app.get("/api/youtube/video", async (req, res) => {
    const v = typeof req.query.v === "string" ? req.query.v : "";
    if (!v.trim()) {
      res.status(400).json({ error: "Missing video ID (v)" });
      return;
    }
    try {
      const result = await fetchYouTubeVideoServer(v);
      res.json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to fetch video details";
      res.status(500).json({ error: message });
    }
  });

  app.post("/api/gemini/chat", async (req, res) => {
    try {
      const result = await handleGeminiChat(req.body ?? {});
      res.json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to generate Gemini response";
      const status = message.includes("required") ? 400 : message.includes("429") ? 429 : 500;
      res.status(status).json({ error: message });
    }
  });

  app.post("/api/gemini/transcribe", async (req, res) => {
    try {
      const result = await handleGeminiTranscribe(req.body ?? {});
      res.json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to transcribe audio";
      const status = message.includes("required") ? 400 : message.includes("429") ? 429 : 500;
      res.status(status).json({ error: message });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const clientDistDir = path.resolve(process.cwd(), "dist/client");
    const fallbackDistDir = path.resolve(process.cwd(), "dist");
    const staticDir = fs.existsSync(clientDistDir) ? clientDistDir : fallbackDistDir;

    app.use(express.static(staticDir));
    app.use((req, res, next) => {
      if (req.path.startsWith("/api/")) {
        res.status(404).json({ error: "API route not found" });
        return;
      }
      if (req.method !== "GET" && req.method !== "HEAD") {
        next();
        return;
      }
      res.sendFile(path.join(staticDir, "index.html"));
    });
  }

  app.listen(port, "0.0.0.0", () => {
    console.log(
      `[Atheneum Server] Listening on http://0.0.0.0:${port} (${isProd ? "prod" : "dev"})`,
    );
  });
}

startServer().catch((err) => {
  console.error("[Atheneum Server] Fatal startup error:", err);
  process.exit(1);
});

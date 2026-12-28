import express from "express";
import fs from "node:fs";
import path from "node:path";
import {
  handleGeminiAskStream,
  handleGeminiChat,
  handleGeminiTranscribe,
} from "./src/server/gemini.ts";
import { fetchYouTubePlaylistServer, fetchYouTubeVideoServer } from "./src/server/youtube.ts";
import {
  fetchSimpMusicTrackDetailsServer,
  searchYouTubeMusicServer,
} from "./src/server/ytmusic.ts";
import { searchWebServer } from "./src/server/webSearch.ts";

function parseCliOption(name: string): string | undefined {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === name && args[i + 1]) {
      return args[i + 1];
    }
    if (arg.startsWith(`${name}=`)) {
      return arg.slice(name.length + 1);
    }
  }
  return undefined;
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT || parseCliOption("--port")) || 3000;
  const host = process.env.HOST || parseCliOption("--host") || "0.0.0.0";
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

  app.get("/api/music/search", async (req, res) => {
    const q = typeof req.query.q === "string" ? req.query.q : "";
    const filter = typeof req.query.filter === "string" ? req.query.filter : "songs";
    if (!q.trim()) {
      res.status(400).json({
        query: "",
        filter: "songs",
        source: "none",
        items: [],
        error: "Missing search query (q)",
      });
      return;
    }
    try {
      const result = await searchYouTubeMusicServer(q, filter);
      res.json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to search YouTube Music";
      res.status(500).json({
        query: q.trim(),
        filter,
        source: "none",
        items: [],
        error: message,
      });
    }
  });

  app.get("/api/music/track-details", async (req, res) => {
    const v = typeof req.query.v === "string" ? req.query.v : "";
    const title = typeof req.query.title === "string" ? req.query.title : "";
    const artist = typeof req.query.artist === "string" ? req.query.artist : "";
    if (!v.trim()) {
      res.status(400).json({
        videoId: "",
        upNext: [],
        lyrics: { source: "none", plain: "", synced: [] },
        error: "Missing video ID (v)",
      });
      return;
    }
    try {
      const result = await fetchSimpMusicTrackDetailsServer(v, title, artist);
      res.status(result.error === "Invalid video ID." ? 400 : 200).json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to fetch track details";
      res.status(500).json({
        videoId: "",
        upNext: [],
        lyrics: { source: "none", plain: "", synced: [] },
        error: message,
      });
    }
  });

  app.get("/api/search/web", async (req, res) => {
    const q = typeof req.query.q === "string" ? req.query.q : "";
    const provider = typeof req.query.provider === "string" ? req.query.provider : "web";
    if (!q.trim()) {
      res.status(400).json({
        query: "",
        provider: "none",
        results: [],
        error: "Missing search query (q)",
      });
      return;
    }
    try {
      const result = await searchWebServer(q, provider);
      res.json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to search web";
      res.status(500).json({
        query: q.trim(),
        provider: "none",
        results: [],
        error: message,
      });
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

  app.post("/api/gemini/ask", async (req, res) => {
    const body = req.body ?? {};
    if (typeof body.question !== "string" || !body.question.trim()) {
      res.status(400).json({ error: "A question is required." });
      return;
    }

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    if (typeof res.flushHeaders === "function") {
      res.flushHeaders();
    }

    let closed = false;
    const onClose = () => {
      closed = true;
    };
    req.on("close", onClose);
    res.on("close", onClose);

    const keepalive = setInterval(() => {
      if (!closed && !res.writableEnded) {
        res.write(": ping\n\n");
      }
    }, 12000);

    const writeEvent = (event: string, data: Record<string, unknown>) => {
      if (!closed && !res.writableEnded) {
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      }
    };

    try {
      const result = await handleGeminiAskStream(body, {
        isAborted: () => closed,
        onModelSelected: (model) => {
          writeEvent("meta", { model });
        },
        onDelta: (text) => {
          writeEvent("delta", { text });
        },
      });

      if (!closed && !res.writableEnded) {
        if (result.emittedChars === 0) {
          writeEvent("delta", {
            text: "No answer text was returned for this page. Try asking a more specific question or open a page that contains selectable text.",
          });
        }
        writeEvent("done", { modelUsed: result.modelUsed });
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to stream answer from Gemini.";
      writeEvent("error", { error: message });
    } finally {
      clearInterval(keepalive);
      req.off("close", onClose);
      res.off("close", onClose);
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        allowedHosts: true,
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

  const server = app.listen(port, host, () => {
    console.log(
      `[Atheneum Server] Listening on http://${host}:${port} (${isProd ? "prod" : "dev"})`,
    );
  });
  server.on("error", (err) => {
    console.error("[Atheneum Server] Failed to bind port:", err);
    process.exit(1);
  });
}

startServer().catch((err) => {
  console.error("[Atheneum Server] Fatal startup error:", err);
  process.exit(1);
});

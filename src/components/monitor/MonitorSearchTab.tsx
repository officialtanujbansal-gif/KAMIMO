import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ExternalLink, Loader2, Play, RotateCcw, Search, Youtube } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type SearchSource = "web" | "youtube" | "wikipedia" | "github";

type WebResult = {
  title: string;
  url: string;
  snippet: string;
  source: string;
};

type VideoResult = {
  id: string;
  title: string;
  artist: string;
  duration: string;
  thumbnail: string;
  url: string;
};

const EXTERNAL_FULL_LINKS = [
  {
    id: "google",
    label: "Google",
    url: (q: string) =>
      q ? `https://www.google.com/search?q=${encodeURIComponent(q)}` : "https://www.google.com/",
  },
  {
    id: "youtube",
    label: "YouTube",
    url: (q: string) =>
      q
        ? `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`
        : "https://www.youtube.com/",
  },
  {
    id: "scholar",
    label: "Scholar",
    url: (q: string) =>
      q
        ? `https://scholar.google.com/scholar?q=${encodeURIComponent(q)}`
        : "https://scholar.google.com/",
  },
  {
    id: "reddit",
    label: "Reddit",
    url: (q: string) =>
      q ? `https://www.reddit.com/search/?q=${encodeURIComponent(q)}` : "https://www.reddit.com/",
  },
  {
    id: "stack",
    label: "Stack Overflow",
    url: (q: string) =>
      q
        ? `https://stackoverflow.com/search?q=${encodeURIComponent(q)}`
        : "https://stackoverflow.com/",
  },
  {
    id: "wolfram",
    label: "Wolfram",
    url: (q: string) =>
      q
        ? `https://www.wolframalpha.com/input?i=${encodeURIComponent(q)}`
        : "https://www.wolframalpha.com/",
  },
];

export function MonitorSearchTab({ initialSource = "web" }: { initialSource?: SearchSource }) {
  const [source, setSource] = useState<SearchSource>(initialSource);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [queryError, setQueryError] = useState<string | null>(null);
  const [webResults, setWebResults] = useState<WebResult[]>([]);
  const [videoResults, setVideoResults] = useState<VideoResult[]>([]);
  const [activeVideo, setActiveVideo] = useState<VideoResult | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const lastSearchRef = useRef<{ query: string; source: SearchSource } | null>(null);

  useEffect(() => {
    setSource(initialSource);
  }, [initialSource]);

  const runSearch = useCallback(async (q: string, nextSource: SearchSource) => {
    const trimmed = q.trim();
    if (!trimmed) {
      setQueryError("Enter a topic or question to search.");
      return;
    }

    setQueryError(null);
    lastSearchRef.current = { query: trimmed, source: nextSource };

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 15_000);

    setLoading(true);
    setError(null);
    setActiveVideo(null);
    setHasSearched(true);

    try {
      if (nextSource === "youtube") {
        const res = await fetch(
          `/api/music/search?q=${encodeURIComponent(trimmed)}&filter=videos`,
          { signal: controller.signal },
        );
        if (!res.ok) {
          throw new Error(`Search returned HTTP ${res.status}`);
        }
        const data = (await res.json()) as { items?: VideoResult[]; error?: string | null };
        if (controller.signal.aborted) return;
        setVideoResults(Array.isArray(data.items) ? data.items : []);
        if (!data.items?.length) setError(data.error || "No YouTube videos found.");
      } else {
        const res = await fetch(
          `/api/search/web?q=${encodeURIComponent(trimmed)}&provider=${encodeURIComponent(nextSource)}`,
          { signal: controller.signal },
        );
        if (!res.ok) {
          throw new Error(`Search returned HTTP ${res.status}`);
        }
        const data = (await res.json()) as { results?: WebResult[]; error?: string | null };
        if (controller.signal.aborted) return;
        setWebResults(Array.isArray(data.results) ? data.results : []);
        if (!data.results?.length) setError(data.error || "No inline results found.");
      }
    } catch (err) {
      if (timedOut) {
        setError("Search timed out after 15 seconds. Please try again.");
      } else if ((err as { name?: string })?.name === "AbortError") {
        return;
      } else {
        setError("Search failed. Retry or open the full view link below.");
      }
    } finally {
      window.clearTimeout(timeoutId);
      if (!controller.signal.aborted || timedOut) setLoading(false);
    }
  }, []);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  const trimmed = query.trim();
  const fullViewHref =
    source === "youtube"
      ? trimmed
        ? `https://www.youtube.com/results?search_query=${encodeURIComponent(trimmed)}`
        : "https://www.youtube.com/"
      : source === "wikipedia"
        ? trimmed
          ? `https://en.wikipedia.org/w/index.php?search=${encodeURIComponent(trimmed)}`
          : "https://en.wikipedia.org/"
        : source === "github"
          ? trimmed
            ? `https://github.com/search?q=${encodeURIComponent(trimmed)}`
            : "https://github.com/"
          : trimmed
            ? `https://www.google.com/search?q=${encodeURIComponent(trimmed)}`
            : "https://www.google.com/";

  return (
    <div className="flex h-full min-h-[380px] flex-col gap-3">
      {/* Search Bar */}
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void runSearch(query, source);
        }}
        className="space-y-1 shrink-0"
      >
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 w-full sm:w-auto sm:flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-cyan-300" />
            <Input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (queryError) setQueryError(null);
              }}
              aria-label="Search query"
              aria-invalid={Boolean(queryError)}
              aria-describedby={queryError ? "monitor-search-error" : undefined}
              placeholder="Search the web, YouTube videos, Wikipedia, or GitHub inside this monitor…"
              className="h-9 bg-black/45 border-white/15 pl-9 pr-3 text-xs text-white placeholder:text-slate-300/75 focus:border-cyan-300"
            />
          </div>
          <Button
            type="submit"
            size="sm"
            disabled={loading}
            title={loading ? "Searching inline…" : undefined}
            className="h-9 bg-cyan-400 text-[#041320] hover:bg-cyan-300 font-bold cursor-pointer shrink-0"
          >
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Search"}
          </Button>
          <a
            href={fullViewHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-white/15 bg-white/8 px-3 text-xs font-semibold text-white hover:bg-white/18 shrink-0"
          >
            <span>Full View</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
        {queryError && (
          <p
            id="monitor-search-error"
            role="alert"
            className="text-[11px] font-medium text-rose-300"
          >
            {queryError}
          </p>
        )}
      </form>

      {/* Source Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
        {(
          [
            { id: "web", label: "Web / Google" },
            { id: "youtube", label: "YouTube Videos" },
            { id: "wikipedia", label: "Wikipedia" },
            { id: "github", label: "GitHub" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setSource(tab.id);
              if (trimmed) void runSearch(trimmed, tab.id);
            }}
            className={cn(
              "rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer",
              source === tab.id
                ? tab.id === "youtube"
                  ? "bg-rose-500 text-white"
                  : "bg-cyan-400 text-[#041320]"
                : "bg-white/6 text-slate-300 hover:bg-white/12 hover:text-white",
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Inline Video Player when a YouTube result is clicked */}
      {activeVideo ? (
        <div className="flex-1 min-h-0 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/40 px-3 py-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setActiveVideo(null)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-200 hover:text-white cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to results</span>
            </button>
            <span className="truncate text-xs font-bold text-white px-2">{activeVideo.title}</span>
            <a
              href={`https://www.youtube.com/watch?v=${encodeURIComponent(activeVideo.id)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/8 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/18 shrink-0"
            >
              <span>Full View</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
          <div className="flex-1 min-h-[260px] overflow-hidden rounded-xl border border-white/15 bg-black">
            <iframe
              key={activeVideo.id}
              src={`https://www.youtube.com/embed/${encodeURIComponent(activeVideo.id)}?autoplay=1&rel=0${
                typeof window !== "undefined"
                  ? `&origin=${encodeURIComponent(window.location.origin)}`
                  : ""
              }`}
              title={activeVideo.title}
              allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
              className="h-full w-full border-0"
            />
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1 holo-scrollbar">
          {error && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-100"
            >
              <span>{error}</span>
              {lastSearchRef.current && (
                <button
                  type="button"
                  onClick={() => {
                    if (lastSearchRef.current) {
                      void runSearch(lastSearchRef.current.query, lastSearchRef.current.source);
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-amber-300/40 bg-amber-400/15 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-400/25 cursor-pointer shrink-0"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Retry</span>
                </button>
              )}
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center py-12 gap-2 text-xs text-slate-300">
              <Loader2 className="h-4 w-4 animate-spin text-cyan-300" />
              <span>Searching inline…</span>
            </div>
          ) : !hasSearched ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-xs text-slate-300">
                Type a topic above to browse web pages, watch YouTube videos, read Wikipedia, or
                find GitHub repos right inside this monitor.
              </p>
              <div className="flex flex-wrap justify-center gap-1.5">
                {[
                  "Linear algebra intuition",
                  "React hooks",
                  "Organic chemistry",
                  "Python async",
                ].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => {
                      setQuery(sample);
                      void runSearch(sample, source);
                    }}
                    className="rounded-full border border-white/12 bg-white/5 px-3 py-1 text-[11px] text-slate-200 hover:border-cyan-300/60 hover:text-white cursor-pointer"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>
          ) : source === "youtube" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {videoResults.map((vid) => (
                <button
                  key={vid.id}
                  type="button"
                  onClick={() => setActiveVideo(vid)}
                  className="group flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] p-2 text-left hover:border-rose-400/60 hover:bg-white/[0.08] transition-all cursor-pointer"
                >
                  <div className="relative h-14 w-24 shrink-0 overflow-hidden rounded-md bg-black">
                    {vid.thumbnail ? (
                      <img
                        src={vid.thumbnail}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Youtube className="h-5 w-5 m-auto text-rose-400" />
                    )}
                    <span className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 group-hover:opacity-100 transition-opacity">
                      <Play className="h-5 w-5 fill-white text-white ml-0.5" />
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-xs font-bold text-white leading-snug">
                      {vid.title}
                    </p>
                    <p className="truncate text-[10.5px] text-slate-300 mt-0.5">
                      {vid.artist}
                      {vid.duration ? ` · ${vid.duration}` : ""}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="space-y-2">
              {webResults.map((r, i) => (
                <div
                  key={`${r.url}-${i}`}
                  className="rounded-xl border border-white/10 bg-white/[0.03] p-3 hover:border-cyan-300/45 hover:bg-white/[0.07] transition-all space-y-1"
                >
                  <div className="flex items-start justify-between gap-2">
                    <a
                      href={r.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs sm:text-sm font-bold text-cyan-200 hover:text-cyan-100 hover:underline leading-snug"
                    >
                      {r.title}
                    </a>
                    <ExternalLink className="h-3.5 w-3.5 text-slate-300 shrink-0 mt-0.5" />
                  </div>
                  <p className="font-mono text-[10px] text-emerald-300/90 truncate">{r.source}</p>
                  {r.snippet && (
                    <p className="line-clamp-2 text-xs text-slate-200 leading-relaxed">
                      {r.snippet}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Compact External Full View Links Footer */}
      <div className="flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-2.5 shrink-0">
        <span className="font-mono text-[9.5px] uppercase tracking-wider text-slate-300 mr-1">
          Open full view:
        </span>
        {EXTERNAL_FULL_LINKS.map((link) => (
          <a
            key={link.id}
            href={link.url(trimmed)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10.5px] font-medium text-slate-200 hover:border-white/30 hover:bg-white/[0.12]"
          >
            <span>{link.label}</span>
            <ExternalLink className="h-2.5 w-2.5 opacity-60" />
          </a>
        ))}
      </div>
    </div>
  );
}

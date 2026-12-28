export type WebSearchResult = {
  title: string;
  url: string;
  snippet: string;
  source: string;
};

export type WebSearchResponse = {
  query: string;
  provider: "web" | "wikipedia" | "github" | "none";
  results: WebSearchResult[];
  error: string | null;
};

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&nbsp;/g, " ");
}

function stripHtmlTags(input: string): string {
  return decodeHtmlEntities(
    input
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim(),
  );
}

function sanitizeHttpUrl(raw: string): string | null {
  try {
    let target = raw.trim();
    if (target.startsWith("//")) target = `https:${target}`;
    // Unwrap DuckDuckGo redirect URLs (`//duckduckgo.com/l/?uddg=...`)
    if (target.includes("duckduckgo.com/l/?")) {
      const parsed = new URL(target);
      const uddg = parsed.searchParams.get("uddg");
      if (uddg) target = decodeURIComponent(uddg);
    }
    const u = new URL(target);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    return u.toString();
  } catch {
    return null;
  }
}

function getHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "web";
  }
}

async function fetchTextTimeout(url: string, init: RequestInit = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    if (!res.ok) return null;
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

async function searchDuckDuckGoHtml(query: string): Promise<WebSearchResult[]> {
  const html = await fetchTextTimeout(
    `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`,
    {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9",
      },
    },
  );
  if (!html) return [];

  const results: WebSearchResult[] = [];
  const blockRegex = /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  const snippetRegex = /<a[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>/gi;

  const links: Array<{ url: string; title: string; index: number }> = [];
  let m: RegExpExecArray | null;
  while ((m = blockRegex.exec(html)) !== null && links.length < 12) {
    const url = sanitizeHttpUrl(decodeHtmlEntities(m[1] || ""));
    const title = stripHtmlTags(m[2] || "");
    if (!url || !title) continue;
    links.push({ url, title, index: m.index });
  }

  const snippets: string[] = [];
  let s: RegExpExecArray | null;
  while ((s = snippetRegex.exec(html)) !== null && snippets.length < links.length) {
    snippets.push(stripHtmlTags(s[1] || ""));
  }

  for (let i = 0; i < links.length; i++) {
    const item = links[i]!;
    results.push({
      title: item.title,
      url: item.url,
      snippet: snippets[i] || "",
      source: getHostname(item.url),
    });
  }

  return results;
}

async function searchWikipedia(query: string): Promise<WebSearchResult[]> {
  const raw = await fetchTextTimeout(
    `https://en.wikipedia.org/w/api.php?action=query&list=search&srlimit=10&format=json&srsearch=${encodeURIComponent(query)}`,
    {
      headers: { "User-Agent": "KamimoStudyDesk/1.0" },
    },
  );
  if (!raw) return [];
  const json = JSON.parse(raw) as {
    query?: { search?: Array<{ title?: string; snippet?: string; pageid?: number }> };
  };
  return (json.query?.search ?? []).map((item) => {
    const title = item.title || "Wikipedia";
    const url = `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`;
    return {
      title,
      url,
      snippet: stripHtmlTags(item.snippet || ""),
      source: "en.wikipedia.org",
    };
  });
}

async function searchGitHub(query: string): Promise<WebSearchResult[]> {
  const raw = await fetchTextTimeout(
    `https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&per_page=10`,
    {
      headers: {
        "User-Agent": "KamimoStudyDesk/1.0",
        Accept: "application/vnd.github+json",
      },
    },
  );
  if (!raw) return [];
  const json = JSON.parse(raw) as {
    items?: Array<{
      full_name?: string;
      html_url?: string;
      description?: string | null;
      stargazers_count?: number;
      language?: string | null;
    }>;
  };
  return (json.items ?? []).map((repo) => ({
    title: repo.full_name || "Repository",
    url: sanitizeHttpUrl(repo.html_url || "") || "https://github.com",
    snippet: [
      repo.description || "No description provided.",
      repo.language ? `· ${repo.language}` : "",
      typeof repo.stargazers_count === "number"
        ? `· ★ ${repo.stargazers_count.toLocaleString()}`
        : "",
    ]
      .filter(Boolean)
      .join(" "),
    source: "github.com",
  }));
}

export async function searchWebServer(
  rawQuery: string,
  rawProvider?: string,
): Promise<WebSearchResponse> {
  const query = rawQuery.trim().slice(0, 140);
  if (!query) {
    return { query: "", provider: "none", results: [], error: "Please enter a search query." };
  }

  try {
    if (rawProvider === "wikipedia") {
      const results = await searchWikipedia(query);
      return { query, provider: "wikipedia", results, error: null };
    }
    if (rawProvider === "github") {
      const results = await searchGitHub(query);
      return { query, provider: "github", results, error: null };
    }

    const webResults = await searchDuckDuckGoHtml(query);
    if (webResults.length > 0) {
      return { query, provider: "web", results: webResults, error: null };
    }

    const wikiFallback = await searchWikipedia(query);
    if (wikiFallback.length > 0) {
      return { query, provider: "wikipedia", results: wikiFallback, error: null };
    }
  } catch {
    // ignore and return clean empty error state
  }

  return {
    query,
    provider: "none",
    results: [],
    error: "No inline results returned. You can open the full search view in a new tab.",
  };
}

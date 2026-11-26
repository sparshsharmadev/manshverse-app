export interface WebSource {
  title: string;
  url: string;
  snippet: string;
  domain: string;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)))
    .replace(/\s+/g, " ")
    .trim();
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, " "));
}

function domainOf(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, "");
  } catch {
    return "web";
  }
}

function unwrapDdgRedirect(href: string): string {
  try {
    if (href.startsWith("//")) href = `https:${href}`;
    const parsed = new URL(href);
    const uddg = parsed.searchParams.get("uddg");
    if (uddg) return decodeURIComponent(uddg);
    return href;
  } catch {
    return href;
  }
}

async function searchDuckDuckGoHtml(query: string, signal?: AbortSignal): Promise<WebSource[]> {
  try {
    const res = await fetch(
      `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`,
      {
        headers: {
          "User-Agent": "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/124.0 Mobile Safari/537.36",
          Accept: "text/html",
        },
        signal,
      }
    );
    if (!res.ok) return [];
    const html = await res.text();
    const results: WebSource[] = [];

    const linkRe = /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    const snippetRe = /<a[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>/gi;

    const links: { url: string; title: string }[] = [];
    let m;
    while ((m = linkRe.exec(html)) && links.length < 8) {
      const url = unwrapDdgRedirect(decodeHtmlEntities(m[1]));
      const title = stripTags(m[2]);
      if (url.startsWith("http") && title) {
        links.push({ url, title });
      }
    }

    const snippets: string[] = [];
    while ((m = snippetRe.exec(html)) && snippets.length < 8) {
      snippets.push(stripTags(m[1]));
    }

    for (let i = 0; i < links.length; i++) {
      results.push({
        title: links[i].title,
        url: links[i].url,
        snippet: snippets[i] || "",
        domain: domainOf(links[i].url),
      });
    }
    return results;
  } catch {
    return [];
  }
}

async function searchWikipedia(query: string, signal?: AbortSignal): Promise<WebSource[]> {
  try {
    const res = await fetch(
      `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
        query
      )}&srlimit=4&utf8=&format=json&origin=*`,
      { signal }
    );
    if (!res.ok) return [];
    const json = await res.json();
    const hits = json?.query?.search;
    if (!Array.isArray(hits)) return [];
    return hits.map((item: any) => {
      const url = `https://en.wikipedia.org/wiki/${encodeURIComponent(String(item.title || "").replace(/\s+/g, "_"))}`;
      return {
        title: String(item.title || "Wikipedia"),
        url,
        snippet: stripTags(String(item.snippet || "")),
        domain: "en.wikipedia.org",
      };
    });
  } catch {
    return [];
  }
}

async function searchDuckDuckGoInstant(query: string, signal?: AbortSignal): Promise<WebSource[]> {
  try {
    const res = await fetch(
      `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`,
      { signal }
    );
    if (!res.ok) return [];
    const data = await res.json();
    const out: WebSource[] = [];
    if (data?.AbstractText && data?.AbstractURL) {
      out.push({
        title: data.Heading || query,
        url: data.AbstractURL,
        snippet: String(data.AbstractText),
        domain: domainOf(data.AbstractURL),
      });
    }
    return out;
  } catch {
    return [];
  }
}

export async function runWebSearch(query: string, signal?: AbortSignal): Promise<WebSource[]> {
  const cleanQuery = query.trim();
  if (!cleanQuery) return [];

  const [ddgHtml, ddgInstant, wiki] = await Promise.all([
    searchDuckDuckGoHtml(cleanQuery, signal),
    searchDuckDuckGoInstant(cleanQuery, signal),
    searchWikipedia(cleanQuery, signal),
  ]);

  const seen = new Set<string>();
  const merged: WebSource[] = [];

  for (const item of [...ddgHtml, ...ddgInstant, ...wiki]) {
    if (!item.url || seen.has(item.url)) continue;
    seen.add(item.url);
    merged.push(item);
    if (merged.length >= 6) break;
  }

  return merged;
}

export async function fetchUrlPreview(rawUrl: string, signal?: AbortSignal): Promise<WebSource | null> {
  try {
    const res = await fetch(rawUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/124.0 Mobile Safari/537.36",
        Accept: "text/html,application/xhtml+xml,text/plain",
      },
      signal,
    });
    if (!res.ok) return null;
    const html = await res.text();
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = titleMatch ? stripTags(titleMatch[1]) : domainOf(rawUrl);

    const cleanedBody = html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ");
    const text = stripTags(cleanedBody).slice(0, 3200);

    if (!text) return null;
    return {
      title,
      url: rawUrl,
      snippet: text,
      domain: domainOf(rawUrl),
    };
  } catch {
    return null;
  }
}

export function extractFirstUrl(text: string): string | null {
  const match = text.match(/https?:\/\/[^\s)>\]"']+/i);
  return match ? match[0] : null;
}

const CASUAL_ONLY_RE =
  /^(?:hi+|hii+|hey+|yo+|sup|hola|hello+|namaste|greetings|ok(?:ay)?|k|kk|cool|nice|great|awesome|thanks|thank you|thx|ty|good (?:morning|afternoon|evening|night)|gm|gn|bye|cya|lol|lmao|haha|hmm+|test(?:ing)?|how are (?:you|u)|what'?s up|who are (?:you|u)|what can (?:you|u) do|what is your name)[!?.~\s]*$/i;

const EXPLICIT_WEB_CUE_RE =
  /\b(?:latest|recent|recently|today|yesterday|tonight|this week|this month|this year|2025|2026|2027|current|currently|right now|live|news|headline|price|cost|weather|forecast|score|standings|match|result|stock|crypto|bitcoin|btc|eth|release|released|version|update|announced|ceo|president|prime minister|election|winner|schedule|trending|search|look up|find online|website|source|sources|citation)\b/i;

const NON_WEB_TASK_RE =
  /^(?:write|create|build|code|debug|fix|refactor|explain|summarize|translate|rewrite|proofread|solve|calculate|derive|prove|convert|format|generate)\b/i;

/**
 * Decides whether a prompt actually warrants live web retrieval when Web Search mode is enabled.
 * Avoids firing searches on greetings, chitchat, or pure coding/math/writing requests.
 */
export function shouldTriggerWebSearch(prompt: string): boolean {
  const trimmed = prompt.trim();
  if (!trimmed) return false;
  if (extractFirstUrl(trimmed)) return true;
  if (CASUAL_ONLY_RE.test(trimmed)) return false;

  if (EXPLICIT_WEB_CUE_RE.test(trimmed)) return true;

  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length < 3) return false;

  if (NON_WEB_TASK_RE.test(trimmed) && !trimmed.includes("?")) return false;

  // Factual / real-world questions of sufficient length
  if (
    trimmed.includes("?") &&
    /\b(?:who|what|when|where|which|how many|how much|is there|did|does|has|are there)\b/i.test(trimmed) &&
    !/\b(?:trigonometric|sin|cos|tan|integral|derivative|function|array|react|typescript|javascript|python|sql|css)\b/i.test(
      trimmed
    )
  ) {
    return words.length >= 4;
  }

  return false;
}

export function formatSearchContext(query: string, sources: WebSource[]): string {
  if (!sources.length) return "";
  const formatted = sources
    .map(
      (s, i) =>
        `[${i + 1}] ${s.title} (${s.domain})\nURL: ${s.url}\nExtract: ${s.snippet.slice(0, 1200)}`
    )
    .join("\n\n");

  return `\n\n[LIVE WEB CONTEXT FOR "${query}"]\nUse these retrieved sources when relevant and cite them inline like [1], [2]. Do not fabricate URLs or dates beyond what is shown or known:\n\n${formatted}`;
}
